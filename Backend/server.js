import express from 'express';
import { MongoClient, ObjectId } from 'mongodb';
import cors from 'cors';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';

dotenv.config({ path: fileURLToPath(new URL('./.env', import.meta.url)) });

const app = express();
const PORT = process.env.PORT || 3001;
const url = process.env.MONGO_URL || 'mongodb://127.0.0.1:27017';
const dbName = process.env.MONGO_DB_NAME || 'scholargrid';
const JWT_SECRET = process.env.JWT_SECRET;

const allowedOrigins = (process.env.CORS_ORIGIN || '')
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean);

app.use(cors({
    origin(origin, callback) {
        if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }
        return callback(new Error('Not allowed by CORS'));
    }
}));
app.use(express.json());

// Only enable TLS when connecting to Atlas (mongodb+srv) or when explicitly requested in the URI.
const usesTls = url.startsWith('mongodb+srv://') || /([?&])(tls|ssl)=true/i.test(url);
const client = new MongoClient(url, {
    ...(usesTls ? { tls: true, tlsAllowInvalidCertificates: false } : {}),
    serverSelectionTimeoutMS: 10000,
});

let db;
let users;
let students;
let dbReadyPromise = null;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Create token after successful login
function createToken(user) {
    return jwt.sign(
        {
            userId: user._id.toString(),
            name: user.name,
            email: user.email,
            role: user.role
        },
        JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || '2h' }
    );
}

// Authentication middleware
function auth(req, res, next) {
    const authHeader = req.headers.authorization;
    const match = typeof authHeader === 'string' ? authHeader.match(/^Bearer\s+(.+)$/i) : null;
    const token = match ? match[1].trim() : '';

    if (!token) {
        return res.status(401).json({ message: 'Token is missing' });
    }

    jwt.verify(token, JWT_SECRET, (err, decoded) => {
        if (err) {
            return res.status(401).json({ message: 'Invalid or expired token' });
        }

        req.user = decoded;
        next();
    });
}

// Admin authorization middleware
function adminOnly(req, res, next) {
    if (req.user.role !== 'admin') {
        return res.status(403).json({
            message: 'Access denied. Admin permission required.'
        });
    }

    next();
}

// Home / health route
app.get('/', (req, res) => {
    res.json({
        app: 'ScholarGrid API',
        status: 'running',
        database: db ? 'connected' : 'initializing'
    });
});

// REGISTER
app.post('/api/auth/register', async (req, res) => {
    try {
        const { name, email, password } = req.body || {};

        if (typeof name !== 'string' || !name.trim() ||
            typeof email !== 'string' || !email.trim() ||
            typeof password !== 'string' || !password) {
            return res.status(400).json({
                message: 'Name, email and password are required'
            });
        }

        const cleanEmail = email.trim().toLowerCase();
        if (!EMAIL_REGEX.test(cleanEmail)) {
            return res.status(400).json({ message: 'Please provide a valid email address' });
        }

        if (password.length < 6) {
            return res.status(400).json({
                message: 'Password must contain at least 6 characters'
            });
        }

        const existingUser = await users.findOne({ email: cleanEmail });
        if (existingUser) {
            return res.status(409).json({ message: 'Email already registered' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const result = await users.insertOne({
            name: name.trim(),
            email: cleanEmail,
            password: hashedPassword,
            role: 'student',
            createdAt: new Date()
        });

        res.status(201).json({
            message: 'Registration successful. You can now log in.',
            userId: result.insertedId
        });

    } catch (err) {
        if (err.code === 11000) {
            return res.status(409).json({ message: 'Email already registered' });
        }

        res.status(500).json({ message: 'Registration failed', error: err.message });
    }
});

// LOGIN
app.post('/api/auth/login', async (req, res) => {
    try {
        const { email, password } = req.body || {};

        if (typeof email !== 'string' || !email.trim() ||
            typeof password !== 'string' || !password) {
            return res.status(400).json({
                message: 'Email and password are required'
            });
        }

        const user = await users.findOne({
            email: email.trim().toLowerCase()
        });

        if (!user) {
            return res.status(401).json({ message: 'Invalid email or password' });
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(401).json({ message: 'Invalid email or password' });
        }

        const token = createToken(user);

        res.status(200).json({
            success: true,
            message: 'Login successful',
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                role: user.role
            }
        });

    } catch (err) {
        res.status(500).json({ message: 'Login failed', error: err.message });
    }
});

// DEMO LOGIN (Admin or Student for college evaluation)
app.post('/api/auth/demo-login', async (req, res) => {
    try {
        if (process.env.DEMO_LOGIN_ENABLED !== 'true') {
            return res.status(403).json({ message: 'Demo login is disabled' });
        }

        const requestedRole = req.body?.role === 'student' ? 'student' : 'admin';
        const demoEmail = requestedRole === 'student'
            ? 'student.demo@scholargrid.local'
            : 'admin.demo@scholargrid.local';

        const user = await users.findOne({ email: demoEmail });

        if (!user) {
            return res.status(500).json({
                message: 'Demo account was not initialized. Restart the backend.'
            });
        }

        const token = createToken(user);

        res.status(200).json({
            success: true,
            message: `${requestedRole === 'admin' ? 'Admin' : 'Student'} demo login successful`,
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                role: user.role
            }
        });

    } catch (err) {
        res.status(500).json({ message: 'Demo login failed', error: err.message });
    }
});

// GET LOGGED-IN USER
app.get('/api/auth/me', auth, async (req, res) => {
    try {
        const user = await users.findOne(
            { _id: new ObjectId(req.user.userId) },
            { projection: { password: 0 } }
        );

        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        res.json({
            id: user._id,
            name: user.name,
            email: user.email,
            role: user.role
        });

    } catch (err) {
        res.status(400).json({ message: 'Unable to get user details' });
    }
});

/** Validate and normalize a student payload for create/update requests. */
function parseStudentPayload(body) {
    const { name, email, age, marks, city, department } = body || {};

    if (typeof name !== 'string' || !name.trim() ||
        typeof email !== 'string' || !email.trim() ||
        age === '' || age === undefined || age === null ||
        marks === '' || marks === undefined || marks === null ||
        typeof city !== 'string' || !city.trim() ||
        typeof department !== 'string' || !department.trim()) {
        return { error: 'Please fill all student fields' };
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(cleanEmail)) {
        return { error: 'Please provide a valid student email address' };
    }

    const ageNumber = Number(age);
    const marksNumber = Number(marks);

    if (!Number.isInteger(ageNumber) || ageNumber < 16 || ageNumber > 100) {
        return { error: 'Age must be a whole number between 16 and 100' };
    }

    if (!Number.isFinite(marksNumber) || marksNumber < 0 || marksNumber > 100) {
        return { error: 'Marks must be between 0 and 100' };
    }

    return {
        data: {
            name: name.trim(),
            email: cleanEmail,
            age: ageNumber,
            marks: marksNumber,
            city: city.trim(),
            department: department.trim()
        }
    };
}

// CREATE STUDENT - Admin only
app.post('/api/students', auth, adminOnly, async (req, res) => {
    try {
        const parsed = parseStudentPayload(req.body);
        if (parsed.error) {
            return res.status(400).json({ message: parsed.error });
        }

        const existingStudent = await students.findOne({ email: parsed.data.email });
        if (existingStudent) {
            return res.status(409).json({ message: 'A student with this email already exists' });
        }

        const student = {
            ...parsed.data,
            createdAt: new Date(),
            updatedAt: new Date()
        };

        const result = await students.insertOne(student);

        res.status(201).json({
            message: 'Student added successfully',
            data: { _id: result.insertedId, ...student }
        });

    } catch (err) {
        if (err.code === 11000) {
            return res.status(409).json({ message: 'Student email already exists' });
        }
        res.status(500).json({ message: 'Unable to add student', error: err.message });
    }
});

// GET ALL STUDENTS + SEARCH + FILTER + SORT + PAGINATION
app.get('/api/students', auth, async (req, res) => {
    try {
        const { city, department, minMarks, minAge, maxAge, sortMarks, search, page, limit } = req.query;
        const query = {};

        if (city) query.city = { $regex: `^${escapeRegex(city)}$`, $options: 'i' };
        if (department) query.department = { $regex: `^${escapeRegex(department)}$`, $options: 'i' };

        if (minMarks !== undefined && minMarks !== '') {
            const value = Number(minMarks);
            if (!Number.isFinite(value) || value < 0 || value > 100) {
                return res.status(400).json({ message: 'minMarks must be between 0 and 100' });
            }
            query.marks = { ...query.marks, $gt: value };
        }

        if (minAge !== undefined && minAge !== '') {
            const value = Number(minAge);
            if (!Number.isFinite(value)) return res.status(400).json({ message: 'Invalid minimum age' });
            query.age = { ...query.age, $gte: value };
        }

        if (maxAge !== undefined && maxAge !== '') {
            const value = Number(maxAge);
            if (!Number.isFinite(value)) return res.status(400).json({ message: 'Invalid maximum age' });
            query.age = { ...query.age, $lte: value };
        }

        if (query.age?.$gte !== undefined && query.age?.$lte !== undefined &&
            query.age.$gte > query.age.$lte) {
            return res.status(400).json({ message: 'Minimum age cannot exceed maximum age' });
        }

        if (search) {
            const safeSearch = escapeRegex(search);
            query.$or = [
                { name: { $regex: safeSearch, $options: 'i' } },
                { email: { $regex: safeSearch, $options: 'i' } },
                { city: { $regex: safeSearch, $options: 'i' } },
                { department: { $regex: safeSearch, $options: 'i' } }
            ];
        }

        let sort = { name: 1 };
        if (sortMarks === 'asc') sort = { marks: 1, name: 1 };
        if (sortMarks === 'desc') sort = { marks: -1, name: 1 };

        const hasPagination = page !== undefined && page !== '' || limit !== undefined && limit !== '';
        let pageNum = 1;
        let limitNum = 0;

        if (hasPagination) {
            pageNum = page ? Number(page) : 1;
            limitNum = limit ? Number(limit) : 10;

            if (!Number.isInteger(pageNum) || pageNum < 1) {
                return res.status(400).json({ message: 'page must be a positive integer' });
            }
            if (!Number.isInteger(limitNum) || limitNum < 1 || limitNum > 100) {
                return res.status(400).json({ message: 'limit must be an integer between 1 and 100' });
            }
        }

        const total = await students.countDocuments(query);

        let cursor = students.find(query).sort(sort);
        if (hasPagination) {
            cursor = cursor.skip((pageNum - 1) * limitNum).limit(limitNum);
        }

        const [result, aggResult, allCities, allDepartments] = await Promise.all([
            cursor.toArray(),
            students.aggregate([
                { $match: query },
                {
                    $group: {
                        _id: null,
                        averageMarks: { $avg: '$marks' },
                        highestMarks: { $max: '$marks' }
                    }
                }
            ]).toArray(),
            students.distinct('city'),
            students.distinct('department')
        ]);

        const statsRow = aggResult[0] || {};
        const totalPages = hasPagination ? Math.max(1, Math.ceil(total / limitNum)) : 1;

        res.status(200).json({
            count: result.length,
            total,
            page: pageNum,
            limit: hasPagination ? limitNum : total,
            totalPages,
            stats: {
                averageMarks: typeof statsRow.averageMarks === 'number'
                    ? Number(statsRow.averageMarks.toFixed(1))
                    : null,
                highestMarks: typeof statsRow.highestMarks === 'number'
                    ? statsRow.highestMarks
                    : null
            },
            facets: {
                cities: allCities.filter(Boolean).sort(),
                departments: allDepartments.filter(Boolean).sort()
            },
            data: result
        });

    } catch (err) {
        res.status(500).json({ message: 'Unable to fetch students', error: err.message });
    }
});

// GET ONE STUDENT
app.get('/api/students/:id', auth, async (req, res) => {
    try {
        if (!ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ message: 'Invalid student ID' });
        }

        const student = await students.findOne({
            _id: new ObjectId(req.params.id)
        });

        if (!student) {
            return res.status(404).json({ message: 'Student not found' });
        }

        res.json({ data: student });

    } catch (err) {
        res.status(500).json({ message: 'Unable to fetch student' });
    }
});

// UPDATE STUDENT - Admin only
app.put('/api/students/:id', auth, adminOnly, async (req, res) => {
    try {
        if (!ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ message: 'Invalid student ID' });
        }

        const parsed = parseStudentPayload(req.body);
        if (parsed.error) {
            return res.status(400).json({ message: parsed.error });
        }

        const duplicate = await students.findOne({
            email: parsed.data.email,
            _id: { $ne: new ObjectId(req.params.id) }
        });

        if (duplicate) {
            return res.status(409).json({ message: 'Another student already uses this email' });
        }

        const result = await students.findOneAndUpdate(
            { _id: new ObjectId(req.params.id) },
            {
                $set: {
                    ...parsed.data,
                    updatedAt: new Date()
                }
            },
            { returnDocument: 'after' }
        );

        if (!result) {
            return res.status(404).json({ message: 'Student not found' });
        }

        res.json({
            message: 'Student updated successfully',
            data: result
        });

    } catch (err) {
        if (err.code === 11000) {
            return res.status(409).json({ message: 'Another student already uses this email' });
        }
        res.status(500).json({ message: 'Unable to update student', error: err.message });
    }
});

// DELETE STUDENT - Admin only
app.delete('/api/students/:id', auth, adminOnly, async (req, res) => {
    try {
        if (!ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ message: 'Invalid student ID' });
        }

        const result = await students.deleteOne({
            _id: new ObjectId(req.params.id)
        });

        if (result.deletedCount === 0) {
            return res.status(404).json({ message: 'Student not found' });
        }

        res.json({ message: 'Student deleted successfully' });

    } catch (err) {
        res.status(500).json({ message: 'Unable to delete student', error: err.message });
    }
});

// INITIAL SAMPLE DATA
async function insertSampleData() {
    const demoAccounts = [
        {
            name: 'Faculty Admin',
            email: 'admin.demo@scholargrid.local',
            password: 'Admin@123',
            role: 'admin'
        },
        {
            name: 'Student Viewer',
            email: 'student.demo@scholargrid.local',
            password: 'Student@123',
            role: 'student'
        }
    ];

    for (const account of demoAccounts) {
        const existing = await users.findOne({ email: account.email });
        if (!existing) {
            const hashedPassword = await bcrypt.hash(account.password, 10);
            await users.insertOne({
                name: account.name,
                email: account.email,
                password: hashedPassword,
                role: account.role,
                createdAt: new Date()
            });
        }
    }

    const sampleStudents = [
        { name: 'Aditya Nair', email: 'aditya.nair@example.com', age: 20, marks: 91, city: 'Bengaluru', department: 'Computer Science' },
        { name: 'Priya Menon', email: 'priya.menon@example.com', age: 21, marks: 94, city: 'Pune', department: 'Data Science' },
        { name: 'Siddharth Rao', email: 'siddharth.rao@example.com', age: 22, marks: 76, city: 'Hyderabad', department: 'Electronics' },
        { name: 'Kavya Iyer', email: 'kavya.iyer@example.com', age: 19, marks: 88, city: 'Chennai', department: 'Computer Science' },
        { name: 'Harshvardhan Joshi', email: 'harsh.joshi@example.com', age: 23, marks: 69, city: 'Jaipur', department: 'Mechanical' },
        { name: 'Ritika Deshmukh', email: 'ritika.deshmukh@example.com', age: 21, marks: 96, city: 'Pune', department: 'Information Technology' },
        { name: 'Manav Kapoor', email: 'manav.kapoor@example.com', age: 22, marks: 81, city: 'Delhi', department: 'Civil' },
        { name: 'Zoya Khan', email: 'zoya.khan@example.com', age: 20, marks: 85, city: 'Lucknow', department: 'Data Science' },
        { name: 'Pranav Kulkarni', email: 'pranav.kulkarni@example.com', age: 24, marks: 73, city: 'Bengaluru', department: 'Electronics' },
        { name: 'Sneha Chatterjee', email: 'sneha.chatterjee@example.com', age: 20, marks: 90, city: 'Kolkata', department: 'Information Technology' },
        { name: 'Yashwant Patel', email: 'yashwant.patel@example.com', age: 22, marks: 79, city: 'Ahmedabad', department: 'Mechanical' },
        { name: 'Diya Sengupta', email: 'diya.sengupta@example.com', age: 21, marks: 87, city: 'Kolkata', department: 'Computer Science' }
    ];

    for (const student of sampleStudents) {
        await students.updateOne(
            { email: student.email },
            {
                $setOnInsert: {
                    ...student,
                    createdAt: new Date(),
                    updatedAt: new Date()
                }
            },
            { upsert: true }
        );
    }

    console.log('Demo accounts and sample student records are ready');
}

// CONNECT DATABASE AND START SERVER
export async function ensureDB() {
    if (db) return db;
    if (!dbReadyPromise) {
        dbReadyPromise = (async () => {
            if (!JWT_SECRET) {
                throw new Error('JWT_SECRET is missing. Add it to Backend/.env');
            }

            await client.connect();

            db = client.db(dbName);
            users = db.collection('users');
            students = db.collection('students');

            await users.createIndex({ email: 1 }, { unique: true });
            await students.createIndex({ email: 1 }, { unique: true });

            await insertSampleData();
            console.log(`MongoDB connected successfully (${dbName})`);
            return db;
        })().catch(err => {
            dbReadyPromise = null;
            throw err;
        });
    }
    return dbReadyPromise;
}

if (process.env.VERCEL !== '1') {
    ensureDB()
        .then(() => {
            app.listen(PORT, () => {
                console.log(`ScholarGrid server running on port ${PORT}`);
            });
        })
        .catch(err => {
            console.log('Database connection error:', err.message);
            process.exit(1);
        });
}

export default app;
