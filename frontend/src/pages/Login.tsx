import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { getErrorMessage } from '../api/auth';
import { useAuth } from '../auth/AuthContext';
import { useToast } from '../components/ToastContext';

const loginSchema = z.object({
  email: z.string().trim().min(1,'Email is required').email('Enter a valid email'),
  password: z.string().min(1,'Password is required')
});

type LoginForm = z.infer<typeof loginSchema>;

export default function Login() {
  const { user, login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/dashboard';

  const {
    register, handleSubmit, setError, clearErrors, formState: {errors, isSubmitting},
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  if (user) return <Navigate to={from} replace />;

  async function onSubmit(values: LoginForm){
    clearErrors('root');

    try{
      await login(values.email, values.password);
      toast.success('You are signed in');
      navigate(from, {replace: true});
    }
    catch(error){
      const message = getErrorMessage(error);
      setError('root', {message});
      toast.error(message);
    }
  }

  return (
    <main className="card">
      <h1>Log in</h1>
      <form onSubmit={handleSubmit(onSubmit)}>
        <label htmlFor="email">Email</label>
        <input
          {...register('email')}
          id="email"
          type="email"
          autoComplete="email"
          aria-invalid={Boolean(errors.email)}
        />

        {errors.email && (
          <p role="alert" className="error">
            {errors.email.message}
          </p>
        )}

        <label htmlFor="password">Password</label>
        <input
          {...register('password')}
          id="password"
          type="password"
          autoComplete="current-password"
          aria-invalid={Boolean(errors.password)}
        />

        {errors.email && (
          <p role="alert" className="error">
            {errors.email.message}
          </p>
        )}

        {errors.root && (
          <p role="alert" className="error">
            {errors.root.message}
          </p>
        )}

        <button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Logging in…' : 'Log in'}
        </button>
      </form>
      <p className="hint">
        New here? <Link to="/signup">Create an account</Link>
      </p>
      <p className='hint'>
        <Link to="/forgot-password">forgot password</Link>
      </p>
    </main>
  );
}
