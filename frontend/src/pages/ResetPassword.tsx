import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router-dom';
import { getErrorMessage, resetPassword } from '../api/auth';
import { useToast } from '../components/ToastContext';
import { z } from 'zod';


const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters'),

    confirmPassword: z
      .string()
      .min(1, 'Please confirm your password'),
  })
  .refine(
    (values) => values.password === values.confirmPassword,
    {
      message: 'Passwords do not match',
      path: ['confirmPassword'],
    },
  );
type resetPasswordForm = z.infer<typeof resetPasswordSchema>;

export default function ResetPassword() {
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';

  const { register, handleSubmit, setError, clearErrors, formState: {errors, isSubmitting}} = useForm<resetPasswordForm>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      password: '',
      confirmPassword: ''
    },
  });

  async function onSubmit(values: resetPasswordForm){
    clearErrors('root');
    if (!/^[\da-f]{64}$/i.test(token)) {
      const message =
        'This reset link is invalid. Request a new one and try again.';

      setError('root', { message });
      toast.error(message);
      return;
    }
    try {
      const message = await resetPassword(token, values.password);
      toast.success(message);

      setError('root', {
        type: 'success',
        message,
      });
    } catch (error) {
      const message = getErrorMessage(error);
      setError('root', { message });
      toast.error(message);
    }
  }

  return (
    <main className="card">
      <h1>Reset password</h1>
      {!token ? (
        <>
          <p role="alert" className="error">
            This reset link is missing its token. Request a new one to continue.
          </p>
          <p className="hint"><Link to="/forgot-password">Request a reset link</Link></p>
        </>
      ) : errors.root?.type === 'success' ? (
        <>
          <p role="status">{errors.root.message}</p>
          <p className="hint"><Link to="/login">Log in with your new password</Link></p>
        </>
      ) : (
        <>
          <p className="hint">Choose a new password. It must be at least 8 characters.</p>
          <form onSubmit={handleSubmit(onSubmit)}>
            <label htmlFor="password">New password</label>
            <input
              {...register('password')}
              id="password"
              type="password"
              autoComplete="new-password"
              aria-invalid={Boolean(errors.password)}
            />

            <label htmlFor="confirm-password">Confirm new password</label>
            <input
              {...register('confirmPassword')} 
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              aria-invalid={Boolean(errors.confirmPassword)}
            />

            {errors.root && (
              <p role="alert" className="error">
                {errors.root.message}
              </p>
            )}

            <button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Updating password…' : 'Update password'}
            </button>
          </form>
          <p className="hint"><Link to="/login">Back to log in</Link></p>
        </>
      )}
    </main>
  );
}
