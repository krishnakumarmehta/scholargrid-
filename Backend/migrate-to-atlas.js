import fs from 'fs/promises';
import dotenv from 'dotenv';
import mongodb from 'mongodb';
import { fileURLToPath } from 'url';

const { MongoClient, BSON } = mongodb;
const { EJSON } = BSON;

dotenv.config({ path: fileURLToPath(new URL('./.env', import.meta.url)) });

const localUrl = process.env.MONGO_URL || 'mongodb://127.0.0.1:27017';
const dbName = process.env.MONGO_DB_NAME || 'scholargrid';
const snapshotPath = fileURLToPath(new URL('./local-db-snapshot.json', import.meta.url));
const targetUrl = process.argv[2] || process.env.ATLAS_MONGO_URL;

/** Load users and students from local MongoDB, falling back to a saved EJSON snapshot. */
async function loadSourceData() {
    if (localUrl.startsWith('mongodb://127.0.0.1') || localUrl.startsWith('mongodb://localhost')) {
        const localClient = new MongoClient(localUrl, { serverSelectionTimeoutMS: 3000 });
        try {
            await localClient.connect();
            const db = localClient.db(dbName);
            const users = await db.collection('users').find({}).toArray();
            const students = await db.collection('students').find({}).toArray();
            await fs.writeFile(snapshotPath, EJSON.stringify({ users, students }, null, 2));
            console.log(`Loaded ${users.length} users and ${students.length} students from local MongoDB.`);
            return { users, students };
        } catch (err) {
            console.log(`Local MongoDB unavailable (${err.message}); trying snapshot file...`);
        } finally {
            await localClient.close().catch(() => {});
        }
    }

    const raw = await fs.readFile(snapshotPath, 'utf8');
    const parsed = EJSON.parse(raw);
    console.log(`Loaded ${parsed.users.length} users and ${parsed.students.length} students from snapshot.`);
    return parsed;
}

/** Upsert documents into target collection keyed by unique email. */
async function upsertByEmail(collection, docs) {
    let inserted = 0;
    for (const doc of docs) {
        const res = await collection.updateOne(
            { email: doc.email },
            { $setOnInsert: doc },
            { upsert: true }
        );
        if (res.upsertedCount > 0) inserted += 1;
    }
    return inserted;
}

async function main() {
    if (!targetUrl) {
        console.error('Usage: npm run migrate:atlas -- "mongodb+srv://<user>:<password>@<cluster>.mongodb.net/"');
        console.error('Or set ATLAS_MONGO_URL in Backend/.env');
        process.exit(1);
    }

    const { users, students } = await loadSourceData();
    const atlasClient = new MongoClient(targetUrl);

    try {
        await atlasClient.connect();
        const db = atlasClient.db(dbName);
        const usersCol = db.collection('users');
        const studentsCol = db.collection('students');

        await usersCol.createIndex({ email: 1 }, { unique: true });
        await studentsCol.createIndex({ email: 1 }, { unique: true });

        const insertedUsers = await upsertByEmail(usersCol, users);
        const insertedStudents = await upsertByEmail(studentsCol, students);

        console.log(`Atlas migration complete (${dbName}):`);
        console.log(`- Users inserted: ${insertedUsers} (total in source: ${users.length})`);
        console.log(`- Students inserted: ${insertedStudents} (total in source: ${students.length})`);
    } finally {
        await atlasClient.close().catch(() => {});
    }
}

main().catch(err => {
    console.error('Migration failed:', err.message);
    process.exit(1);
});
