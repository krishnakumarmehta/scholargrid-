import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { API_URL } from './api';

export default function Login() {
    const navigate = useNavigate();
    const [form, setForm] = useState({ email: '', password: '' });
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    async function submitLogin(e) {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            const response = await fetch(`${API_URL}/api/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(form)
            });
            const data = await response.json().catch(() => ({}));

            if (!response.ok) throw new Error(data.message || 'Login failed');

            localStorage.setItem('token', data.token);
            localStorage.setItem('user', JSON.stringify(data.user));
            navigate('/dashboard');
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }

    async function demoLogin(role = 'admin') {
        setError('');
        setLoading(true);

        try {
            const response = await fetch(`${API_URL}/api/auth/demo-login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ role })
            });
            const data = await response.json().catch(() => ({}));

            if (!response.ok) throw new Error(data.message || 'Demo login failed');

            localStorage.setItem('token', data.token);
            localStorage.setItem('user', JSON.stringify(data.user));
            navigate('/dashboard');
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }

    return (
        <main className="sg-auth-shell">
            <section className="sg-auth-hero">
                <div className="sg-brand">
                    <span className="sg-brand-icon"><i className="bi bi-grid-1x2-fill"></i></span>
                    <span>ScholarGrid</span>
                </div>

                <div className="sg-hero-content">
                    <div className="sg-hero-pill">
                        <i className="bi bi-mortarboard-fill"></i>
                        <span>Academic Portal</span>
                    </div>
                    <h1>Manage student records with <span>clarity &amp; speed.</span></h1>
                    <p className="sg-hero-lead">
                        A unified campus workspace for student profiles, academic performance, and everyday administration.
                    </p>
                </div>

                <div className="sg-hero-footer">
                    <span>SCHOLARGRID · STUDENT PORTAL</span>
                    <span className="mono-text">CAMPUS 2026</span>
                </div>
            </section>

            <section className="sg-auth-form-side">
                <div className="sg-auth-card">
                    <div className="sg-auth-mobile-brand sg-brand sg-brand-dark">
                        <span className="sg-brand-icon"><i className="bi bi-grid-1x2-fill"></i></span>
                        <span>ScholarGrid</span>
                    </div>

                    <p className="sg-auth-eyebrow">Portal Sign In</p>
                    <h2>Welcome back</h2>
                    <p className="sg-auth-sub">Enter your email and password to access your workspace.</p>

                    {error && <div className="alert alert-danger py-2 rounded-3">{error}</div>}

                    <form onSubmit={submitLogin}>
                        <div className="mb-3">
                            <label className="sg-field-label">Email address</label>
                            <input
                                className="sg-input"
                                type="email"
                                placeholder="name@university.edu"
                                value={form.email}
                                onChange={e => setForm({ ...form, email: e.target.value })}
                                required
                            />
                        </div>

                        <div className="mb-4">
                            <label className="sg-field-label">Password</label>
                            <div className="sg-input-group">
                                <input
                                    className="sg-input sg-input-with-toggle"
                                    type={showPassword ? 'text' : 'password'}
                                    placeholder="Enter your password"
                                    value={form.password}
                                    onChange={e => setForm({ ...form, password: e.target.value })}
                                    required
                                />
                                <button
                                    type="button"
                                    className="sg-eye-btn"
                                    onClick={() => setShowPassword(prev => !prev)}
                                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                                >
                                    <i className={`bi ${showPassword ? 'bi-eye-slash' : 'bi-eye'}`}></i>
                                </button>
                            </div>
                        </div>

                        <button className="sg-btn-primary w-100" disabled={loading}>
                            {loading ? 'Signing in...' : 'Sign in to ScholarGrid'}
                            <i className="bi bi-arrow-right"></i>
                        </button>
                    </form>

                    <div className="sg-divider">OR</div>

                    <button
                        type="button"
                        className="sg-demo-btn w-100"
                        onClick={() => demoLogin('admin')}
                        disabled={loading}
                    >
                        <div className="d-flex align-items-center justify-content-between w-100">
                            <div>
                                <strong><i className="bi bi-shield-lock-fill"></i> Enter Admin Demo</strong>
                                <span>Preview full directory &amp; record management</span>
                            </div>
                            <i className="bi bi-arrow-up-right fs-5"></i>
                        </div>
                    </button>

                    <div className="sg-auth-switch">
                        New to ScholarGrid?
                        <Link to="/signup">Create a student account</Link>
                    </div>
                </div>
            </section>
        </main>
    );
}
