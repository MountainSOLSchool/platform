# /// script
# requires-python = ">=3.11"
# dependencies = ["onnx==1.24.0", "onnxruntime==1.32.0", "numpy==2.6.0"]
# ///
"""Makes the files Slingshot needs to match captions to a voice on the phone.

    uv run tools/slingshot-listen/prepare.py

Writes the speech model and the program that runs it, both compressed, to
libs/angular/slingshot/src/listen, and their names and sizes to
listen/manifest.ts. Run it again after changing the version of onnxruntime-web:
the program has to come from the same version as the script that starts it.

The model is NVIDIA's stt_en_conformer_ctc_small (CC BY 4.0), as exported to
ONNX by the sherpa-onnx project. Here it loses two big tables that are only
needed for hours of sound, and its weights are stored in a quarter of the space.
"""
import gzip
import hashlib
import tempfile
import urllib.request
from pathlib import Path

import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper
from onnxruntime.quantization import QuantType, quantize_dynamic

ROOT = Path(__file__).resolve().parents[2]
LIBRARY = ROOT / "libs/angular/slingshot/src"
OUT = LIBRARY / "listen"
RUNTIME = ROOT / "node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm"

MODEL_URL = (
    "https://huggingface.co/csukuangfj/sherpa-onnx-nemo-ctc-en-conformer-small"
    "/resolve/808a1d9d688b060b008b4fb50817e0b1cb51e572/model.onnx"
)
MODEL_SHA256 = "441328b21c76594232602e7bb10aad195809502093b39b16ebeba06ef86e0b17"

POSITIONS = "onnx::Slice_714"
# 30 seconds of sound. The app sends less at a time.
MOST_FRAMES = 750


def download() -> bytes:
    with urllib.request.urlopen(MODEL_URL) as response:
        data = response.read()
    if hashlib.sha256(data).hexdigest() != MODEL_SHA256:
        raise SystemExit("The model isn't the one this script was written for.")
    return data


def shrink(model: onnx.ModelProto) -> onnx.ModelProto:
    """Leaves out padding masks, as we send one recording at a time, and most positions."""
    graph = model.graph
    nodes = []
    for node in graph.node:
        if node.op_type == "Constant" and node.attribute[0].name == "value":
            node.attribute[0].t.name = node.output[0]
            graph.initializer.append(node.attribute[0].t)
        else:
            nodes.append(node)
    constants = {tensor.name: tensor for tensor in graph.initializer}

    unmasked: dict[str, str] = {}
    kept = []
    for node in nodes:
        for i, name in enumerate(node.input):
            node.input[i] = unmasked.get(name, name)
        fill = constants.get(node.input[1]) if node.op_type == "Where" else None
        if fill is not None and numpy_helper.to_array(fill).size == 1:
            unmasked[node.output[0]] = node.input[2]
        else:
            kept.append(node)

    table = numpy_helper.to_array(constants[POSITIONS])
    middle = table.shape[1] // 2
    near = table[:, middle - MOST_FRAMES + 1 : middle + MOST_FRAMES]
    constants[POSITIONS].CopyFrom(
        numpy_helper.from_array(near.astype(np.float16), POSITIONS)
    )
    for tensor in constants.values():
        if tensor.data_type == TensorProto.INT64:
            value = numpy_helper.to_array(tensor)
            if value.size == 1 and value.item() == middle + 1:
                smaller = np.full(value.shape, MOST_FRAMES, np.int64)
                tensor.CopyFrom(numpy_helper.from_array(smaller, tensor.name))
    at = next(i for i, node in enumerate(kept) if POSITIONS in node.input)
    output = kept[at].output[0]
    kept[at].output[0] = f"{output}_half"
    kept.insert(
        at + 1,
        helper.make_node("Cast", [f"{output}_half"], [output], to=TensorProto.FLOAT),
    )

    needed = {graph.output[0].name}
    used = []
    for node in reversed(kept):
        if needed.intersection(node.output):
            used.append(node)
            needed.update(node.input)
    smaller = helper.make_model(
        helper.make_graph(
            used[::-1],
            "listen",
            [value for value in graph.input if value.name in needed],
            list(graph.output),
            [tensor for tensor in graph.initializer if tensor.name in needed],
        ),
        opset_imports=[helper.make_opsetid("", model.opset_import[0].version)],
    )
    smaller.ir_version = 8
    return smaller


def round_filters(model: onnx.ModelProto) -> onnx.ModelProto:
    """Stores the filters in 8 bits. They're worked with in full, which is as fast."""
    graph = model.graph
    constants = {tensor.name: tensor for tensor in graph.initializer}
    nodes = []
    for node in graph.node:
        weights = constants.get(node.input[1]) if node.op_type == "Conv" else None
        if weights is not None and np.prod(weights.dims) >= 512:
            name = weights.name
            values = numpy_helper.to_array(weights)
            others = tuple(range(1, values.ndim))
            scale = np.maximum(np.abs(values).max(others), 1e-9) / 127
            rounded = np.round(values / scale.reshape(-1, *[1] * len(others)))
            graph.initializer.remove(weights)
            graph.initializer.extend(
                [
                    numpy_helper.from_array(rounded.astype(np.int8), f"{name}_8"),
                    numpy_helper.from_array(scale.astype(np.float32), f"{name}_scale"),
                ]
            )
            nodes.append(
                helper.make_node(
                    "DequantizeLinear", [f"{name}_8", f"{name}_scale"], [name], axis=0
                )
            )
        nodes.append(node)
    del graph.node[:]
    graph.node.extend(nodes)
    return model


def make_model() -> bytes:
    with tempfile.TemporaryDirectory() as folder:
        whole, rounded = Path(folder) / "whole.onnx", Path(folder) / "rounded.onnx"
        onnx.save(shrink(onnx.load_model_from_string(download())), whole)
        quantize_dynamic(
            whole,
            rounded,
            op_types_to_quantize=["MatMul"],
            weight_type=QuantType.QInt8,
            extra_options={"MatMulConstBOnly": True},
        )
        model = round_filters(onnx.load(rounded))
    onnx.checker.check_model(model)
    return model.SerializeToString()


def write(name: str, data: bytes) -> str:
    """The name changes with the content, so phones can keep a file for good."""
    packed = gzip.compress(data, 9, mtime=0)
    file = f"{name}-{hashlib.sha256(packed).hexdigest()[:8]}.bin"
    (OUT / file).write_bytes(packed)
    print(f"{file}: {len(packed) / 1e6:.1f} MB, {len(data) / 1e6:.1f} MB unpacked")
    return f"{{ name: '{file}', bytes: {len(packed)} }}"


def main() -> None:
    model, runtime = make_model(), RUNTIME.read_bytes()
    OUT.mkdir(exist_ok=True)
    for old in OUT.glob("*.bin"):
        old.unlink()
    lines = [
        "// Written by tools/slingshot-listen/prepare.py",
        f"export const MODEL_FILE = {write('model', model)};",
        f"export const RUNTIME_FILE = {write('runtime', runtime)};",
    ]
    (LIBRARY / "lib/listen/manifest.ts").write_text("\n".join(lines) + "\n")


if __name__ == "__main__":
    main()
