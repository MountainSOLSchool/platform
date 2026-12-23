/** Matches the new enrollment: `enroll-shell`, `class-card` and `night-hills`. */
export const STYLES = `
:root{--green:#063;--ink:#14290a;--muted:#4b5a45;--line:#d5dfd0;--tint:#f1f5ee;--night:#143300;--heading:'EB Garamond',Georgia,serif}
*{box-sizing:border-box}
body{margin:0;background:#fff;color:var(--ink);font:16px/1.5 'Nunito Sans','Helvetica Neue',sans-serif}
a{color:var(--green)}
a:focus-visible{outline:3px solid #f6c445;outline-offset:2px}
h1,h2,h3{margin:0;font-family:var(--heading);font-weight:600;line-height:1.15;overflow-wrap:break-word}
h1{font-size:34px;line-height:1.05}
h2{font-size:27px}
h3{font-size:22px}
p{margin:0}
header{background:var(--night);padding:8px 16px}
header a{display:inline-flex;align-items:center;gap:10px;min-height:48px;color:#fff;font:600 23px var(--heading);text-decoration:none}
header img{border-radius:7px}
.hills{position:relative;display:flex;align-items:flex-end;min-height:170px;overflow:hidden;color:#fff;background:linear-gradient(#17254d,#1f6076)}
.hills svg{position:absolute;inset:0;width:100%;height:100%}
.hills h1{position:relative;width:100%;max-width:760px;margin:0 auto;padding:16px 16px 14px;text-shadow:0 1px 6px #143300}
main>.content,footer>div{max-width:760px;margin:0 auto;padding:16px}
.content{display:flex;flex-direction:column;gap:14px}
.muted{color:var(--muted)}
.photo{display:block;width:100%;height:auto;max-height:380px;border-radius:14px;object-fit:cover}
.card{position:relative;padding:16px;border:2px solid var(--line);border-radius:18px}
.card .photo{height:180px;margin-bottom:12px}
.card h3{margin-bottom:4px}
.card h3 a{color:inherit;text-decoration:none}
.card h3 a::after{content:'';position:absolute;inset:0;border-radius:16px}
.card h3 a:focus-visible{outline:0}
.card h3 a:focus-visible::after{outline:3px solid #f6c445}
.card .more{margin-top:8px;color:var(--green);font-weight:700}
.badge{font-weight:700}
dl{margin:0;padding:16px;border-radius:18px;background:var(--tint)}
dl div{display:flex;gap:12px;padding:4px 0}
dt{flex:0 0 64px;font-weight:700}
dd{margin:0;min-width:0;overflow-wrap:break-word}
.about>*{margin:0 0 12px}
.about{overflow-wrap:break-word}
.notice{padding:12px 16px;border-radius:14px;background:#fdf3d3}
.button{display:flex;align-items:center;justify-content:center;min-height:52px;padding:8px 24px;border-radius:14px;background:var(--green);color:#fff;font-size:17px;font-weight:700;text-align:center;text-decoration:none}
.link{display:inline-flex;align-items:center;min-height:44px;font-weight:700}
.bar{position:sticky;bottom:0;padding:12px 16px max(14px,env(safe-area-inset-bottom));border-top:1px solid var(--line);background:#fff}
.bar .button{max-width:728px;margin:0 auto}
footer{margin-top:16px;background:var(--tint)}
footer a{display:inline-flex;align-items:center;min-height:44px;margin-right:20px}
@media(min-width:700px){.cards{display:grid;grid-template-columns:1fr 1fr;gap:14px}}
.cards{display:grid;gap:14px}
`;
