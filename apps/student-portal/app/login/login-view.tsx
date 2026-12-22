import { Card } from 'primereact/card';
import { Button } from 'primereact/button';
import { InputText } from 'primereact/inputtext';
import { Message } from 'primereact/message';
import { LoginViewModel } from './login-view-model';

const CREATE_ACCOUNT_URL = 'https://enrollment.mountainsol.org/user/create';

export default function LoginView(props: {
    viewModel: LoginViewModel;
    onEmailChange: (email: string) => void;
    onPasswordChange: (email: string) => void;
    onSendPasswordEmail: () => void;
    onLogin: () => void;
}) {
    const { email, isSubmitInProgress, problem, passwordEmail, errors } =
        props.viewModel;

    return (
        <Card title="Sign in" style={{ width: '25em', maxWidth: '100%' }}>
            <form
                className="p-fluid"
                noValidate
                onSubmit={(event) => {
                    event.preventDefault();
                    props.onLogin();
                }}
            >
                <div className="p-field mb-3">
                    <label htmlFor="email">Email</label>
                    <InputText
                        id="email"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => props.onEmailChange(e.target.value)}
                        placeholder="Your email"
                        aria-describedby="email-error"
                    />
                    <small id="email-error" className="p-error">
                        {errors.email}
                    </small>
                </div>
                <div className="p-field mb-3">
                    <label htmlFor="password">Password</label>
                    <InputText
                        id="password"
                        type="password"
                        autoComplete="current-password"
                        onChange={(e) => props.onPasswordChange(e.target.value)}
                        placeholder="Your password"
                        aria-describedby="password-error"
                    />
                    <small id="password-error" className="p-error">
                        {errors.password}
                    </small>
                </div>
                <div role="alert">
                    {problem && (
                        <Message
                            severity="error"
                            text={problem}
                            className="mb-3"
                        />
                    )}
                </div>
                <Button
                    type="submit"
                    label="Sign in"
                    loading={isSubmitInProgress}
                />
                <Button
                    type="button"
                    className="p-button-text mt-2"
                    label="Forgot your password? Set a new one"
                    loading={passwordEmail.isSending}
                    onClick={() => props.onSendPasswordEmail()}
                />
                <div role="status">
                    {passwordEmail.sent && (
                        <Message severity="success" text={passwordEmail.sent} />
                    )}
                    {passwordEmail.problem && (
                        <Message
                            severity="error"
                            text={passwordEmail.problem}
                        />
                    )}
                </div>
            </form>
            <p className="mb-0">
                <a href={CREATE_ACCOUNT_URL}>First time? Create an account.</a>
            </p>
        </Card>
    );
}
