import { useDispatch, useSelector } from 'react-redux';
import { loginSlice, selectLoginViewModel } from './loginSlice';
import { LoginViewModel } from '../../app/login/login-view-model';

export function useLoginStore(): {
    viewModel: LoginViewModel;
    login: () => void;
    sendPasswordEmail: () => void;
    setEmail: (email: string) => void;
    setPassword: (email: string) => void;
} {
    const viewModel = useSelector(selectLoginViewModel);
    const dispatch = useDispatch();

    return {
        viewModel,
        login: () => dispatch(loginSlice.actions.logIn()),
        sendPasswordEmail: () =>
            dispatch(loginSlice.actions.sendPasswordEmail()),
        setEmail: (email) => dispatch(loginSlice.actions.setEmail(email)),
        setPassword: (password) =>
            dispatch(loginSlice.actions.setPassword(password)),
    };
}
