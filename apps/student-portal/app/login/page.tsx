'use client';
import LoginView from './login-view';
import { useLoginStore } from '../../store/login/useLoginStore';
import {
    sendPasswordEmailEpic,
    submitLoginEpic,
} from '../../store/login/loginEpics';
import { useRouter } from 'next/navigation';
import { useEpic } from '@sharakai/use-redux-observable-epic';

export default function LoginWithRegisteredEpics() {
    useEpic(submitLoginEpic(useRouter()));
    useEpic(sendPasswordEmailEpic);

    return <Login />;
}

function Login() {
    const loginStore = useLoginStore();

    return (
        <LoginView
            viewModel={loginStore.viewModel}
            onEmailChange={(email) => loginStore.setEmail(email)}
            onPasswordChange={(password) => loginStore.setPassword(password)}
            onSendPasswordEmail={() => loginStore.sendPasswordEmail()}
            onLogin={() => loginStore.login()}
        ></LoginView>
    );
}
