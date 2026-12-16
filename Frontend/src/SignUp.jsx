import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { API_URL } from './api';

export default function SignUp() {
    const navigate = useNavigate();
    const [form, setForm] = useState({ name: '', email: '', password: '' });
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [loading, setLoading] = useState(false);

    async function submit(e) {
        e.preventDefault();
        setError('');
        setSuccess('');
        setLoading(true);

        try {
            const response = await fetch(`${API_URL}/api/auth/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(form)
            });
            const data = await response.json().catch(() => ({}));

            if (!response.ok) throw new Error(data.message || 'Registration failed');

            setSuccess(data.message);
            setTimeout(() => navigate('/login'), 900);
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
                        <i className="bi bi-person-plus-fill"></i>
                        <span>Student Registration</span>
                    </div>
                    <h1>Create your <span>ScholarGrid</span> student profile.</h1>
                    <p className="sg-hero-lead">
                        Register in seconds to view your department directory, track academic standings, and stay organized.
                    </p>
                </div>

                <div className="sg-hero-footer">
                    <span>SCHOLARGRID · ACADEMIC RECORDS</span>
                    <span className="mono-text">CAMPUS 2026</span>
                </div>
            </section>

            <section className="sg-auth-form-side">
                <div className="sg-auth-card">
                    <div className="sg-auth-mobile-brand sg-brand sg-brand-dark">
                        <span className="sg-brand-icon"><i className="bi bi-grid-1x2-fill"></i></span>
                        <span>ScholarGrid</span>
                    </div>

                    <p className="sg-auth-eyebrow">New Student Account</p>
                    <h2>Create account</h2>
                    <p className="sg-auth-sub">Public sign-ups are registered with the Student role.</p>

                    {error && <div className="alert alert-danger py-2 rounded-3">{error}</div>}
                    {success && <div className="alert alert-success py-2 rounded-3">{success}</div>}

                    <form onSubmit={submit}>
                        <div className="mb-3">
                            <label className="sg-field-label">Full name</label>
                            <input
                                className="sg-input"
                                value={form.name}
                                onChange={e => setForm({ ...form, name: e.target.value })}
                                placeholder="e.g. Krishna Kumar"
                                required
                            />
                        </div>

                        <div className="mb-3">
                            <label className="sg-field-label">Email address</label>
                            <input
                                className="sg-input"
                                type="email"
                                value={form.email}
                                onChange={e => setForm({ ...form, email: e.target.value })}
                                placeholder="name@university.edu"
                                required
                            />
                        </div>

                        <div className="mb-4">
                            <label className="sg-field-label">Password</label>
                            <div className="sg-input-group">
                                <input
                                    className="sg-input sg-input-with-toggle"
                                    type={showPassword ? 'text' : 'password'}
                                    minLength="6"
                                    value={form.password}
                                    onChange={e => setForm({ ...form, password: e.target.value })}
                                    placeholder="Minimum 6 characters"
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
                            {loading ? 'Creating account...' : 'Create student account'}
                            <i className="bi bi-arrow-right"></i>
                        </button>
                    </form>

                    <div className="sg-auth-switch">
                        Already have an account?
                        <Link to="/login">Sign in</Link>
                    </div>
                </div>
            </section>
        </main>
    );
}
