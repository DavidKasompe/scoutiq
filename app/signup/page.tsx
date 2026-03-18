'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { signUp } from '@/lib/auth-client';
import styles from '../auth.module.css';

export default function SignupPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const result = await signUp.email({
        name,
        email,
        password,
        callbackURL: '/dashboard',
      });
      if (result.error) {
        setError(result.error.message || 'Sign up failed');
      } else {
        router.push('/dashboard');
      }
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.page}>
      <header className={styles.navbar}>
        <Link href="/" className={styles.brand}>
          <span className={styles.brandMark}>S</span>
          <span className={styles.brandText}>ScoutIQ</span>
        </Link>

        <div className={styles.navActions}>
          <Link href="/" className={styles.navLink}>
            Back to home
          </Link>
          <Link href="/login" className={styles.navButton}>
            Log in
          </Link>
        </div>
      </header>

      <main className={styles.main}>
        <section className={styles.card}>
          <div className={styles.cardHeader}>
            <span className={styles.eyebrow}>Create account</span>
            <h1 className={styles.title}>Set up your ScoutIQ workspace</h1>
            <p className={styles.subtitle}>
              Create an account to track competitors, collect live web data with Apify, and work from one interface.
            </p>
          </div>

          <form onSubmit={handleSubmit} className={styles.form}>
            {error && <div className={styles.error}>{error}</div>}

            <label className={styles.field}>
              <span>Full name</span>
              <input
                id="name"
                type="text"
                className={styles.input}
                placeholder="Alex Johnson"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </label>

            <label className={styles.field}>
              <span>Email address</span>
              <input
                id="email"
                type="email"
                className={styles.input}
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </label>

            <label className={styles.field}>
              <span>Password</span>
              <input
                id="password"
                type="password"
                className={styles.input}
                placeholder="Minimum 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
              />
            </label>

            <button type="submit" disabled={loading} className={styles.submitButton}>
              {loading ? 'Creating account...' : 'Create account'}
            </button>
          </form>

          <p className={styles.footerText}>
            Already have an account?{' '}
            <Link href="/login" className={styles.footerLink}>
              Log in
            </Link>
          </p>
        </section>
      </main>
    </div>
  );
}
