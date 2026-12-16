import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from './api';

const emptyForm = {
    name: '', email: '', age: '', marks: '', city: '', department: ''
};

function readStoredUser() {
    try {
        return JSON.parse(localStorage.getItem('user') || '{}') || {};
    } catch {
        return {};
    }
}

function getMarksTier(marks) {
    if (marks >= 85) return 'high';
    if (marks >= 65) return 'mid';
    return 'low';
}

export default function Dashboard() {
    const navigate = useNavigate();
    const user = readStoredUser();
    const isAdmin = user.role === 'admin';

    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [activeView, setActiveView] = useState('all'); // 'all' | 'top'
    const [students, setStudents] = useState([]);
    const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 6, totalPages: 1 });
    const [stats, setStats] = useState({ averageMarks: null, highestMarks: null });
    const [facets, setFacets] = useState({
        cities: ['Ahmedabad', 'Bengaluru', 'Chennai', 'Delhi', 'Hyderabad', 'Jaipur', 'Kolkata', 'Lucknow', 'Pune'],
        departments: ['Civil', 'Computer Science', 'Data Science', 'Electronics', 'Information Technology', 'Mechanical']
    });

    const [filters, setFilters] = useState({
        search: '', city: '', department: '', minMarks: '',
        minAge: '', maxAge: '', sortMarks: '', page: 1, limit: 6
    });

    const [form, setForm] = useState(emptyForm);
    const [editingId, setEditingId] = useState(null);
    const [showForm, setShowForm] = useState(false);
    const [detailStudent, setDetailStudent] = useState(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState(null);

    const [error, setError] = useState('');
    const [modalError, setModalError] = useState('');
    const [notice, setNotice] = useState('');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    async function loadStudents() {
        setLoading(true);
        setError('');

        try {
            const params = new URLSearchParams();
            Object.entries(filters).forEach(([key, value]) => {
                if (value !== '' && value !== null && value !== undefined) {
                    params.append(key, value);
                }
            });

            const result = await apiRequest(`/api/students?${params.toString()}`);
            setStudents(result.data || []);
            setPagination({
                total: result.total ?? (result.data ? result.data.length : 0),
                page: result.page ?? 1,
                limit: result.limit ?? filters.limit,
                totalPages: result.totalPages ?? 1
            });
            if (result.stats) {
                setStats(result.stats);
            }
            if (result.facets?.cities?.length || result.facets?.departments?.length) {
                setFacets(prev => ({
                    cities: result.facets.cities?.length ? result.facets.cities : prev.cities,
                    departments: result.facets.departments?.length ? result.facets.departments : prev.departments
                }));
            }
        } catch (err) {
            if (!localStorage.getItem('token')) {
                navigate('/login', { replace: true });
                return;
            }
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        const timer = setTimeout(loadStudents, 220);
        return () => clearTimeout(timer);
    }, [
        filters.search,
        filters.city,
        filters.department,
        filters.minMarks,
        filters.minAge,
        filters.maxAge,
        filters.sortMarks,
        filters.page,
        filters.limit
    ]);

    function updateFilter(patch) {
        setFilters(prev => ({ ...prev, ...patch, page: 1 }));
    }

    function switchSidebarView(view) {
        setActiveView(view);
        setSidebarOpen(false);
        if (view === 'top') {
            setFilters(prev => ({ ...prev, minMarks: '85', sortMarks: 'desc', page: 1 }));
        } else {
            setFilters(prev => ({ ...prev, minMarks: '', sortMarks: '', page: 1 }));
        }
    }

    function clearFilters() {
        setActiveView('all');
        setFilters(prev => ({
            search: '', city: '', department: '', minMarks: '',
            minAge: '', maxAge: '', sortMarks: '', page: 1, limit: prev.limit
        }));
    }

    function logout() {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        navigate('/login');
    }

    function showToast(msg) {
        setNotice(msg);
        setTimeout(() => setNotice(''), 2800);
    }

    function openAdd() {
        setEditingId(null);
        setForm(emptyForm);
        setShowForm(true);
        setModalError('');
    }

    function openEdit(student) {
        setEditingId(student._id);
        setForm({
            name: student.name,
            email: student.email,
            age: student.age,
            marks: student.marks,
            city: student.city,
            department: student.department
        });
        setShowForm(true);
        setModalError('');
    }

    async function viewStudentDetails(id) {
        setDetailLoading(true);
        setError('');
        try {
            const res = await apiRequest(`/api/students/${id}`);
            setDetailStudent(res.data);
        } catch (err) {
            if (!localStorage.getItem('token')) {
                navigate('/login', { replace: true });
                return;
            }
            setError(err.message);
        } finally {
            setDetailLoading(false);
        }
    }

    async function saveStudent(e) {
        e.preventDefault();
        setModalError('');
        setSaving(true);

        try {
            const path = editingId ? `/api/students/${editingId}` : '/api/students';
            await apiRequest(path, {
                method: editingId ? 'PUT' : 'POST',
                body: JSON.stringify(form)
            });

            setShowForm(false);
            showToast(editingId ? 'Student record updated.' : 'New student added.');
            await loadStudents();
        } catch (err) {
            if (!localStorage.getItem('token')) {
                navigate('/login', { replace: true });
                return;
            }
            setModalError(err.message);
        } finally {
            setSaving(false);
        }
    }

    async function confirmDeleteStudent() {
        if (!deleteTarget) return;
        setSaving(true);
        try {
            await apiRequest(`/api/students/${deleteTarget._id}`, { method: 'DELETE' });
            setDeleteTarget(null);
            showToast('Student record removed.');
            await loadStudents();
        } catch (err) {
            if (!localStorage.getItem('token')) {
                navigate('/login', { replace: true });
                return;
            }
            setError(err.message);
            setDeleteTarget(null);
        } finally {
            setSaving(false);
        }
    }

    const startItem = pagination.total === 0 ? 0 : (pagination.page - 1) * (filters.limit || pagination.total) + 1;
    const endItem = Math.min(pagination.total, startItem + students.length - 1);

    return (
        <div className="sg-app-shell">
            <div className={`sg-sidebar-overlay ${sidebarOpen ? 'open' : ''}`} onClick={() => setSidebarOpen(false)} />

            <aside className={`sg-sidebar ${sidebarOpen ? 'open' : ''}`}>
                <div className="sg-sidebar-head">
                    <div className="sg-brand">
                        <span className="sg-brand-icon"><i className="bi bi-grid-1x2-fill"></i></span>
                        <span>ScholarGrid</span>
                    </div>
                    <button className="sg-sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="Close menu">
                        <i className="bi bi-x-lg"></i>
                    </button>
                </div>

                <div className="sg-nav-section">
                    <div className="sg-nav-label">Directory Views</div>
                    <button
                        className={`sg-nav-btn ${activeView === 'all' ? 'active' : ''}`}
                        onClick={() => switchSidebarView('all')}
                    >
                        <i className="bi bi-people-fill"></i>
                        <span>All Students</span>
                    </button>
                    <button
                        className={`sg-nav-btn ${activeView === 'top' ? 'active' : ''}`}
                        onClick={() => switchSidebarView('top')}
                    >
                        <i className="bi bi-award-fill"></i>
                        <span>Top Scorers (85+)</span>
                    </button>
                </div>

                {isAdmin && (
                    <div className="sg-nav-section">
                        <div className="sg-nav-label">Quick Actions</div>
                        <button
                            className="sg-nav-btn"
                            onClick={() => { setSidebarOpen(false); openAdd(); }}
                        >
                            <i className="bi bi-person-plus-fill"></i>
                            <span>Add New Student</span>
                        </button>
                    </div>
                )}

                <div className="sg-sidebar-info">
                    <strong>{isAdmin ? 'Admin Permissions' : 'Student Permissions'}</strong>
                    {isAdmin
                        ? 'You can create, inspect, edit, and delete student records.'
                        : 'Read-only access enabled. You can view, search, filter, and sort records.'}
                </div>

                <div className="sg-sidebar-footer">
                    <div className="sg-user-card">
                        <div className="sg-user-avatar">{(user.name || 'U').slice(0, 1).toUpperCase()}</div>
                        <div className="sg-user-meta">
                            <strong>{user.name || 'Campus User'}</strong>
                            <span>{isAdmin ? 'Administrator' : 'Student'}</span>
                        </div>
                    </div>
                    <button className="sg-logout-btn" onClick={logout}>
                        <i className="bi bi-box-arrow-right"></i>
                        <span>Sign out</span>
                    </button>
                </div>
            </aside>

            <div className="sg-workspace">
                <header className="sg-topbar">
                    <div className="sg-topbar-left">
                        <button className="sg-menu-toggle" onClick={() => setSidebarOpen(true)} aria-label="Open menu">
                            <i className="bi bi-list"></i>
                        </button>
                        <div className="sg-page-title">
                            <h1>{activeView === 'top' ? 'Top Performing Students' : 'Student Directory'}</h1>
                            <p>Search, filter, sort, and manage academic profiles in real time.</p>
                        </div>
                    </div>

                    <div className="sg-topbar-actions">
                        <span className="sg-status-pill">
                            <span className="sg-status-dot"></span>
                            Portal Active
                        </span>
                        {isAdmin && (
                            <button className="sg-btn-primary" onClick={openAdd}>
                                <i className="bi bi-plus-lg"></i>
                                <span>Add Student</span>
                            </button>
                        )}
                    </div>
                </header>

                <main className="sg-main-content">
                    {error && <div className="alert alert-danger py-2 rounded-3 mb-3">{error}</div>}
                    {notice && <div className="alert alert-success py-2 rounded-3 mb-3">{notice}</div>}

                    <section className="sg-kpi-grid">
                        <div className="sg-kpi-card">
                            <div className="sg-kpi-top">
                                <span className="sg-kpi-label">Matching Records</span>
                                <span className="sg-kpi-icon indigo"><i className="bi bi-people"></i></span>
                            </div>
                            <div className="sg-kpi-value">{String(pagination.total).padStart(2, '0')}</div>
                            <div className="sg-kpi-sub">Total matching current query</div>
                        </div>

                        <div className="sg-kpi-card">
                            <div className="sg-kpi-top">
                                <span className="sg-kpi-label">Average Marks</span>
                                <span className="sg-kpi-icon sky"><i className="bi bi-graph-up-arrow"></i></span>
                            </div>
                            <div className="sg-kpi-value">
                                {stats.averageMarks !== null ? stats.averageMarks : '—'}
                                <small>/100</small>
                            </div>
                            <div className="sg-kpi-sub">Across filtered students</div>
                        </div>

                        <div className="sg-kpi-card">
                            <div className="sg-kpi-top">
                                <span className="sg-kpi-label">Highest Score</span>
                                <span className="sg-kpi-icon emerald"><i className="bi bi-trophy"></i></span>
                            </div>
                            <div className="sg-kpi-value">
                                {stats.highestMarks !== null ? stats.highestMarks : '—'}
                                <small>/100</small>
                            </div>
                            <div className="sg-kpi-sub">Peak performance in view</div>
                        </div>

                        <div className="sg-kpi-card">
                            <div className="sg-kpi-top">
                                <span className="sg-kpi-label">Access Level</span>
                                <span className="sg-kpi-icon amber"><i className="bi bi-shield-lock"></i></span>
                            </div>
                            <div className="sg-kpi-value" style={{ fontSize: '21px', paddingTop: '4px' }}>
                                {isAdmin ? 'Admin CRUD' : 'Read Only'}
                            </div>
                            <div className="sg-kpi-sub">{isAdmin ? 'Create · Edit · Delete' : 'View & Filter Only'}</div>
                        </div>
                    </section>

                    <section className="sg-card">
                        <div className="sg-card-header">
                            <div>
                                <h2>Academic Records</h2>
                                <p>Filter by city, department, marks threshold, age range, and sort order.</p>
                            </div>
                            <span className="sg-count-badge">{pagination.total} STUDENTS</span>
                        </div>

                        <div className="sg-filters-bar">
                            <div className="sg-filters-row">
                                <div className="sg-search-box">
                                    <i className="bi bi-search"></i>
                                    <input
                                        value={filters.search}
                                        onChange={e => updateFilter({ search: e.target.value })}
                                        placeholder="Search name, email, city or department..."
                                    />
                                </div>

                                <select
                                    className="sg-select"
                                    value={filters.city}
                                    onChange={e => updateFilter({ city: e.target.value })}
                                >
                                    <option value="">All cities</option>
                                    {facets.cities.map(city => <option key={city} value={city}>{city}</option>)}
                                </select>

                                <select
                                    className="sg-select"
                                    value={filters.department}
                                    onChange={e => updateFilter({ department: e.target.value })}
                                >
                                    <option value="">All departments</option>
                                    {facets.departments.map(dept => <option key={dept} value={dept}>{dept}</option>)}
                                </select>

                                <select
                                    className="sg-select"
                                    value={filters.sortMarks}
                                    onChange={e => updateFilter({ sortMarks: e.target.value })}
                                >
                                    <option value="">Sort: Name (A–Z)</option>
                                    <option value="desc">Marks: High to Low</option>
                                    <option value="asc">Marks: Low to High</option>
                                </select>
                            </div>

                            <div className="sg-filters-subrow">
                                <label className="sg-range-label">
                                    Marks &gt;
                                    <input
                                        className="sg-mini-input"
                                        type="number"
                                        min="0"
                                        max="100"
                                        placeholder="e.g. 75"
                                        value={filters.minMarks}
                                        onChange={e => {
                                            setActiveView('all');
                                            updateFilter({ minMarks: e.target.value });
                                        }}
                                    />
                                </label>

                                <label className="sg-range-label">
                                    Age from
                                    <input
                                        className="sg-mini-input"
                                        type="number"
                                        min="16"
                                        max="100"
                                        placeholder="Min"
                                        value={filters.minAge}
                                        onChange={e => updateFilter({ minAge: e.target.value })}
                                    />
                                </label>

                                <label className="sg-range-label">
                                    Age to
                                    <input
                                        className="sg-mini-input"
                                        type="number"
                                        min="16"
                                        max="100"
                                        placeholder="Max"
                                        value={filters.maxAge}
                                        onChange={e => updateFilter({ maxAge: e.target.value })}
                                    />
                                </label>

                                <label className="sg-range-label">
                                    Per page
                                    <select
                                        className="sg-mini-input"
                                        style={{ width: '82px' }}
                                        value={filters.limit}
                                        onChange={e => updateFilter({ limit: e.target.value ? Number(e.target.value) : '' })}
                                    >
                                        <option value={6}>6</option>
                                        <option value={10}>10</option>
                                        <option value={25}>25</option>
                                        <option value="">All</option>
                                    </select>
                                </label>

                                <button type="button" className="sg-reset-link" onClick={clearFilters}>
                                    <i className="bi bi-arrow-counterclockwise me-1"></i>
                                    Reset filters
                                </button>
                            </div>
                        </div>

                        <div className="table-responsive">
                            <table className="table sg-table align-middle">
                                <thead>
                                    <tr>
                                        <th>STUDENT</th>
                                        <th>DEPARTMENT</th>
                                        <th>CITY</th>
                                        <th>AGE</th>
                                        <th>MARKS</th>
                                        <th className="text-end">ACTIONS</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {loading ? (
                                        <tr>
                                            <td colSpan={6} className="text-center py-5 text-muted">
                                                Loading student records...
                                            </td>
                                        </tr>
                                    ) : students.length === 0 ? (
                                        <tr>
                                            <td colSpan={6} className="text-center py-5 text-muted">
                                                No student records match your current filters.
                                            </td>
                                        </tr>
                                    ) : students.map((student, index) => {
                                        const initials = student.name
                                            .split(' ')
                                            .filter(Boolean)
                                            .map(part => part[0])
                                            .slice(0, 2)
                                            .join('')
                                            .toUpperCase();
                                        const tier = getMarksTier(student.marks);

                                        return (
                                            <tr key={student._id}>
                                                <td>
                                                    <div className="sg-student-cell">
                                                        <span className={`sg-student-avatar sg-av-${index % 5}`}>{initials}</span>
                                                        <div className="sg-student-meta">
                                                            <strong>{student.name}</strong>
                                                            <small>{student.email}</small>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td><span className="sg-dept-pill">{student.department}</span></td>
                                                <td>{student.city}</td>
                                                <td className="mono-text">{student.age}</td>
                                                <td>
                                                    <div className="sg-marks-wrap">
                                                        <div className="sg-marks-bar">
                                                            <div
                                                                className={`sg-marks-fill ${tier}`}
                                                                style={{ width: `${Math.min(100, Math.max(0, student.marks))}%` }}
                                                            />
                                                        </div>
                                                        <span className="sg-marks-num">{student.marks}%</span>
                                                    </div>
                                                </td>
                                                <td className="text-end">
                                                    <div className="sg-action-group">
                                                        <button
                                                            type="button"
                                                            className="sg-icon-btn"
                                                            title="View student details"
                                                            onClick={() => viewStudentDetails(student._id)}
                                                        >
                                                            <i className="bi bi-eye"></i>
                                                        </button>
                                                        {isAdmin && (
                                                            <>
                                                                <button
                                                                    type="button"
                                                                    className="sg-icon-btn"
                                                                    title="Edit student"
                                                                    onClick={() => openEdit(student)}
                                                                >
                                                                    <i className="bi bi-pencil-square"></i>
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    className="sg-icon-btn danger"
                                                                    title="Delete student"
                                                                    onClick={() => setDeleteTarget(student)}
                                                                >
                                                                    <i className="bi bi-trash3"></i>
                                                                </button>
                                                            </>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        <div className="sg-pagination-bar">
                            <span>
                                {pagination.total > 0
                                    ? `Showing ${startItem}–${endItem} of ${pagination.total} records`
                                    : '0 records'}
                            </span>

                            <div className="sg-page-controls">
                                <button
                                    type="button"
                                    className="sg-page-btn"
                                    disabled={pagination.page <= 1}
                                    onClick={() => setFilters(prev => ({ ...prev, page: prev.page - 1 }))}
                                >
                                    Prev
                                </button>
                                {Array.from({ length: pagination.totalPages }, (_, i) => i + 1).map(pageNum => (
                                    <button
                                        key={pageNum}
                                        type="button"
                                        className={`sg-page-btn ${pageNum === pagination.page ? 'active' : ''}`}
                                        onClick={() => setFilters(prev => ({ ...prev, page: pageNum }))}
                                    >
                                        {pageNum}
                                    </button>
                                ))}
                                <button
                                    type="button"
                                    className="sg-page-btn"
                                    disabled={pagination.page >= pagination.totalPages}
                                    onClick={() => setFilters(prev => ({ ...prev, page: prev.page + 1 }))}
                                >
                                    Next
                                </button>
                            </div>
                        </div>
                    </section>
                </main>
            </div>

            {showForm && (
                <div className="sg-modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setShowForm(false); }}>
                    <div className="sg-modal">
                        <div className="sg-modal-head">
                            <div>
                                <p className="sg-auth-eyebrow">{editingId ? 'Update Record' : 'New Student'}</p>
                                <h3>{editingId ? 'Edit student profile' : 'Add a new student'}</h3>
                            </div>
                            <button type="button" className="sg-modal-close" onClick={() => setShowForm(false)}>
                                <i className="bi bi-x-lg"></i>
                            </button>
                        </div>

                        <form onSubmit={saveStudent}>
                            <div className="row g-3">
                                {[
                                    ['name', 'Full name', 'text', 'e.g. Ananya Verma'],
                                    ['email', 'Email address', 'email', 'ananya@example.com'],
                                    ['age', 'Age (16–100)', 'number', '20'],
                                    ['marks', 'Marks (0–100)', 'number', '88'],
                                    ['city', 'City', 'text', 'Bengaluru'],
                                    ['department', 'Department', 'text', 'Computer Science']
                                ].map(([key, label, type, placeholder]) => (
                                    <div className="col-md-6" key={key}>
                                        <label className="sg-field-label">{label}</label>
                                        <input
                                            className="sg-input"
                                            type={type}
                                            placeholder={placeholder}
                                            min={key === 'age' ? 16 : key === 'marks' ? 0 : undefined}
                                            max={key === 'age' ? 100 : key === 'marks' ? 100 : undefined}
                                            value={form[key]}
                                            onChange={e => setForm({ ...form, [key]: e.target.value })}
                                            required
                                        />
                                    </div>
                                ))}
                            </div>

                            {modalError && <div className="alert alert-danger mt-3 py-2 rounded-3">{modalError}</div>}

                            <div className="d-flex justify-content-end gap-2 mt-4">
                                <button type="button" className="sg-btn-secondary" onClick={() => setShowForm(false)}>
                                    Cancel
                                </button>
                                <button className="sg-btn-primary" disabled={saving}>
                                    {saving ? 'Saving...' : editingId ? 'Save changes' : 'Add student'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {(detailStudent || detailLoading) && (
                <div className="sg-modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setDetailStudent(null); }}>
                    <div className="sg-modal">
                        <div className="sg-modal-head">
                            <div>
                                <p className="sg-auth-eyebrow">Student Profile</p>
                                <h3>{detailLoading ? 'Loading...' : detailStudent?.name}</h3>
                            </div>
                            <button type="button" className="sg-modal-close" onClick={() => setDetailStudent(null)}>
                                <i className="bi bi-x-lg"></i>
                            </button>
                        </div>

                        {detailStudent && !detailLoading && (
                            <>
                                <div className="sg-detail-grid">
                                    <div className="sg-detail-box">
                                        <span>Email</span>
                                        <strong>{detailStudent.email}</strong>
                                    </div>
                                    <div className="sg-detail-box">
                                        <span>Department</span>
                                        <strong>{detailStudent.department}</strong>
                                    </div>
                                    <div className="sg-detail-box">
                                        <span>City</span>
                                        <strong>{detailStudent.city}</strong>
                                    </div>
                                    <div className="sg-detail-box">
                                        <span>Age</span>
                                        <strong>{detailStudent.age} years</strong>
                                    </div>
                                    <div className="sg-detail-box">
                                        <span>Marks</span>
                                        <strong>{detailStudent.marks} / 100</strong>
                                    </div>
                                    <div className="sg-detail-box">
                                        <span>Record ID</span>
                                        <strong className="mono-text" style={{ fontSize: '12px' }}>{detailStudent._id}</strong>
                                    </div>
                                </div>
                                <div className="d-flex justify-content-end mt-4">
                                    <button type="button" className="sg-btn-primary" onClick={() => setDetailStudent(null)}>
                                        Close
                                    </button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}

            {deleteTarget && (
                <div className="sg-modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setDeleteTarget(null); }}>
                    <div className="sg-modal" style={{ width: 'min(440px, 100%)' }}>
                        <div className="sg-modal-head">
                            <div>
                                <p className="sg-auth-eyebrow" style={{ color: '#ef4444' }}>Confirm Deletion</p>
                                <h3>Remove student record?</h3>
                            </div>
                            <button type="button" className="sg-modal-close" onClick={() => setDeleteTarget(null)}>
                                <i className="bi bi-x-lg"></i>
                            </button>
                        </div>
                        <p className="text-muted mb-4" style={{ fontSize: '14px' }}>
                            Are you sure you want to permanently remove <strong>{deleteTarget.name}</strong> ({deleteTarget.email}) from the directory?
                        </p>
                        <div className="d-flex justify-content-end gap-2">
                            <button type="button" className="sg-btn-secondary" onClick={() => setDeleteTarget(null)}>
                                Cancel
                            </button>
                            <button
                                type="button"
                                className="btn btn-danger px-3 fw-semibold"
                                style={{ borderRadius: '10px' }}
                                disabled={saving}
                                onClick={confirmDeleteStudent}
                            >
                                {saving ? 'Deleting...' : 'Delete student'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
