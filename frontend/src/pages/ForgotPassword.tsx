import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { getErrorMessage, requestPasswordReset } from '../api/auth';
import { useToast } from '../components/ToastContext';

const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Email is required')
    .email('Enter a valid email address'),
});

type ForgotPasswordForm = z.infer<typeof forgotPasswordSchema>;

export default function ForgotPassword() {
  const toast = useToast();
  const [submitted, setSubmitted] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    clearErrors,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordForm>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: '',
    },
  });

  const email = watch('email');

  async function onSubmit(values: ForgotPasswordForm) {
    clearErrors('root');

    try {
      await requestPasswordReset(values.email);
      setSubmitted(true);
    } catch (error) {
      const message = getErrorMessage(error);
      setError('root', { message });
      toast.error(message);
    }
  }

  function tryAnotherEmail() {
    reset();
    setSubmitted(false);
  }

  return (
    <main className="card">
      {submitted ? (
        <section aria-labelledby="reset-request-title" role="status">
          <h1 id="reset-request-title">Check your inbox</h1>

          <p className="hint">
            If an account is associated with <strong>{email}</strong>, password
            reset instructions will be sent shortly. Check your spam folder too.
          </p>

          <button
            type="button"
            className="secondary"
            onClick={tryAnotherEmail}
          >
            Try another email
          </button>
        </section>
      ) : (
        <>
          <h1>Forgot password?</h1>

          <p className="hint">
            Enter your email address and we’ll send password reset instructions
            if an account is registered with it.
          </p>

          <form onSubmit={handleSubmit(onSubmit)}>
            <label htmlFor="email">Email</label>

            <input
              {...register('email')}
              type="email"
              id="email"
              autoComplete="email"
              aria-invalid={Boolean(errors.email)}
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
              {isSubmitting ? 'Sending…' : 'Send reset instructions'}
            </button>
          </form>
        </>
      )}

      <p className="hint">
        <Link to="/login">Back to log in</Link>
      </p>
    </main>
  );
}