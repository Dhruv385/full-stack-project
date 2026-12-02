import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { getErrorMessage } from '../api/auth';
import { useAuth } from '../auth/AuthContext';
import { useToast } from '../components/ToastContext';
import { z } from 'zod';

const signupSchema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  email: z.string().trim().min(1, 'Email is required').email('Enter a valid email'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

type SignUpForm = z.infer<typeof signupSchema>;

export default function Signup() {
  const { user, signup } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const { register, handleSubmit, setError, clearErrors, formState: { errors, isSubmitting } } = useForm<SignUpForm>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
    },
  });

  if (user) return <Navigate to="/dashboard" replace />;

  async function onSubmit(values: SignUpForm) {
    clearErrors('root');

    try {
      await signup(values.name, values.email, values.password);

      toast.success('Your account has been created.');
      navigate('/dashboard', { replace: true });
    } catch (error) {
      const message = getErrorMessage(error);

      setError('root', {
        message,
      });

      toast.error(message);
    }
  }

  return (
    <main className="card">
      <h1>Create your account</h1>
      <form onSubmit={handleSubmit(onSubmit)}>
        <label htmlFor="name">Name</label>
        <input
          {...register('name')}
          id="name"
          autoComplete="name"
          aria-invalid={Boolean(errors.name)}
        />

        <label htmlFor="email">Email</label>
        <input
          {...register('email')}
          id="email"
          type="email"
          autoComplete="email"
          aria-invalid={Boolean(errors.email)}
        />

        <label htmlFor="password">Password</label>
        <input
          {...register('password')}
          id="password"
          type="password"
          autoComplete="new-password"
          aria-invalid={Boolean(errors.password)}
        />

        {errors.root && (
          <p role="alert" className="error">
            {errors.root.message}
          </p>
        )}

        <button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Creating account…' : 'Create account'}
        </button>
      </form>
      <p className="hint">
        Already registered? <Link to="/login">Log in</Link>
      </p>
    </main>
  );
}
