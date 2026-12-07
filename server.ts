import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import { getApps, initializeApp } from 'firebase-admin/app';
import { DecodedIdToken, getAuth } from 'firebase-admin/auth';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const firebaseConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig = fs.existsSync(firebaseConfigPath)
  ? JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8'))
  : {};

if (getApps().length === 0) {
  initializeApp({
    projectId: firebaseConfig.projectId || process.env.GOOGLE_CLOUD_PROJECT,
  });
}

const UPLOAD_BASE_DIR = path.resolve(process.cwd(), 'uploads');
const MATERIALS_DIR = path.resolve(UPLOAD_BASE_DIR, 'materials');
const CONTACT_STORE_PATH = path.resolve(UPLOAD_BASE_DIR, 'contact-inquiries.json');

fs.mkdirSync(MATERIALS_DIR, { recursive: true });

type UserRole = 'student' | 'teacher' | 'admin';

interface AuthenticatedRequest extends Request {
  user?: DecodedIdToken;
  rawToken?: string;
  userRole?: UserRole;
  accountStatus?: 'active' | 'inactive';
  userClassId?: string;
}

interface ContactInquiry {
  id: string;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  createdAt: string;
}

const BOOTSTRAP_ADMIN_EMAIL = 'jaishilsakhare3@gmail.com';

async function resolveCallerRole(
  uid: string,
  idToken: string,
  email?: string
): Promise<{ role: UserRole; status: 'active' | 'inactive'; classId?: string }> {
  if (email && email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL) {
    return { role: 'admin', status: 'active' };
  }

  const projectId = firebaseConfig.projectId || process.env.GOOGLE_CLOUD_PROJECT;
  const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
  if (!projectId) {
    return { role: 'student', status: 'active' };
  }

  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents/users/${encodeURIComponent(uid)}`;
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    if (!response.ok) {
      return { role: 'student', status: 'active' };
    }
    const docData = (await response.json()) as {
      fields?: {
        role?: { stringValue?: string };
        status?: { stringValue?: string };
        classId?: { stringValue?: string };
      };
    };
    const roleVal = docData.fields?.role?.stringValue;
    const statusVal = docData.fields?.status?.stringValue;
    const classIdVal = docData.fields?.classId?.stringValue;
    const role: UserRole =
      roleVal === 'admin' || roleVal === 'teacher' || roleVal === 'student'
        ? roleVal
        : 'student';
    const status: 'active' | 'inactive' = statusVal === 'inactive' ? 'inactive' : 'active';
    return { role, status, classId: classIdVal?.trim() || undefined };
  } catch (err) {
    console.error('Role resolution fallback to student:', err);
    return { role: 'student', status: 'active' };
  }
}

async function fetchMaterialAccessMeta(
  materialId: string,
  idToken: string
): Promise<{ status?: string; classId?: string } | null> {
  if (!/^[a-zA-Z0-9_\-]{1,128}$/.test(materialId)) return null;
  const projectId = firebaseConfig.projectId || process.env.GOOGLE_CLOUD_PROJECT;
  const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
  if (!projectId) return null;

  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents/materials/${encodeURIComponent(materialId)}`;
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    if (!response.ok) return null;
    const docData = (await response.json()) as {
      fields?: {
        status?: { stringValue?: string };
        classId?: { stringValue?: string };
      };
    };
    return {
      status: docData.fields?.status?.stringValue,
      classId: docData.fields?.classId?.stringValue,
    };
  } catch {
    return null;
  }
}

async function requireFirebaseAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }

  try {
    const decoded = await getAuth().verifyIdToken(token);
    if (!decoded.email_verified) {
      res.status(403).json({ error: 'Please verify your email address before continuing.' });
      return;
    }
    req.user = decoded;
    req.rawToken = token;
    next();
  } catch (err) {
    console.error('Token verification failed:', err);
    res.status(401).json({ error: 'Session expired or invalid token. Please sign in again.' });
  }
}

function requireRole(allowedRoles: UserRole[]) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user || !req.rawToken) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const resolved = await resolveCallerRole(req.user.uid, req.rawToken, req.user.email);
    req.userRole = resolved.role;
    req.accountStatus = resolved.status;
    req.userClassId = resolved.classId;

    if (resolved.status !== 'active') {
      res.status(403).json({ error: 'Your account is currently deactivated. Contact an administrator.' });
      return;
    }
    if (!allowedRoles.includes(resolved.role)) {
      res.status(403).json({
        error: `Access denied. Only ${allowedRoles.join(' or ')} accounts can perform this action.`,
      });
      return;
    }
    next();
  };
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB PDF cap
    files: 1,
  },
});

function readContactInquiries(): ContactInquiry[] {
  try {
    if (!fs.existsSync(CONTACT_STORE_PATH)) return [];
    const raw = fs.readFileSync(CONTACT_STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeContactInquiries(items: ContactInquiry[]) {
  fs.writeFileSync(CONTACT_STORE_PATH, JSON.stringify(items.slice(0, 200), null, 2), 'utf-8');
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, school: 'KB VIJAIN ACADEMY' });
  });

  app.get('/api/auth/role', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    if (!req.user || !req.rawToken) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const resolved = await resolveCallerRole(req.user.uid, req.rawToken, req.user.email);
    res.json({
      uid: req.user.uid,
      email: req.user.email || '',
      role: resolved.role,
      status: resolved.status,
    });
  });

  // Upload PDF study material (verified Teachers & Administrators only)
  app.post(
    '/api/materials/upload',
    requireFirebaseAuth,
    requireRole(['teacher', 'admin']),
    (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      upload.single('file')(req, res, (err: unknown) => {
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            res.status(400).json({ error: 'PDF file exceeds the 10 MB size limit.' });
            return;
          }
          res.status(400).json({ error: `Upload error: ${err.message}` });
          return;
        }
        if (err) {
          res.status(400).json({ error: 'Unable to process uploaded file.' });
          return;
        }
        next();
      });
    },
    (req: AuthenticatedRequest, res: Response) => {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Please select a PDF file to upload.' });
        return;
      }

      const ext = path.extname(file.originalname).toLowerCase();
      if (ext !== '.pdf' || file.mimetype !== 'application/pdf') {
        res.status(400).json({ error: 'Only PDF documents (.pdf) are permitted.' });
        return;
      }

      // Verify %PDF magic bytes
      const header = file.buffer.subarray(0, 4).toString('ascii');
      if (header !== '%PDF') {
        res.status(400).json({ error: 'The uploaded file is not a valid PDF document.' });
        return;
      }

      const safeId = crypto.randomUUID();
      const storedFilename = `${safeId}.pdf`;
      const targetPath = path.resolve(MATERIALS_DIR, storedFilename);

      if (!targetPath.startsWith(MATERIALS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid target file path.' });
        return;
      }

      fs.writeFileSync(targetPath, file.buffer);

      const cleanOriginalName = path
        .basename(file.originalname)
        .replace(/[^a-zA-Z0-9._\- ]/g, '_')
        .slice(0, 180);

      res.status(201).json({
        url: `/api/materials/file/${storedFilename}`,
        fileName: cleanOriginalName,
        sizeBytes: file.size,
      });
    }
  );

  // Serve uploaded PDF securely to authenticated, active academy members
  app.get(
    '/api/materials/file/:filename',
    requireFirebaseAuth,
    requireRole(['student', 'teacher', 'admin']),
    async (req: AuthenticatedRequest, res: Response) => {
      const filename = String(req.params.filename || '');
      if (!/^[a-f0-9\-]{10,80}\.pdf$/i.test(filename)) {
        res.status(400).json({ error: 'Invalid PDF filename.' });
        return;
      }

      const materialId = typeof req.query.materialId === 'string' ? req.query.materialId.trim() : '';
      if (req.userRole === 'student') {
        if (!materialId || !req.rawToken) {
          res.status(403).json({ error: 'Please open this PDF from the Study Materials section to verify class access.' });
          return;
        }
        const meta = await fetchMaterialAccessMeta(materialId, req.rawToken);
        if (!meta || meta.status !== 'published') {
          res.status(403).json({ error: 'You do not have permission to access this study material.' });
          return;
        }
        if (req.userClassId && meta.classId && meta.classId !== req.userClassId) {
          res.status(403).json({ error: 'This material is restricted to students enrolled in its class.' });
          return;
        }
      }

      const resolvedPath = path.resolve(MATERIALS_DIR, filename);
      if (!resolvedPath.startsWith(MATERIALS_DIR + path.sep)) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }

      if (!fs.existsSync(resolvedPath)) {
        res.status(404).json({ error: 'Study material file not found.' });
        return;
      }

      const rawName = typeof req.query.name === 'string' ? req.query.name : filename;
      const safeDownloadName =
        path
          .basename(rawName)
          .replace(/[^a-zA-Z0-9._\- ]/g, '_')
          .replace(/\.pdf$/i, '')
          .slice(0, 150) || filename.replace(/\.pdf$/i, '');

      const disposition = req.query.download === '1' ? 'attachment' : 'inline';

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `${disposition}; filename="${safeDownloadName}.pdf"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      res.sendFile(resolvedPath);
    }
  );

  // Public contact inquiry submission
  app.post('/api/contact', (req: Request, res: Response) => {
    const { name, email, phone, subject, message } = req.body ?? {};
    if (
      typeof name !== 'string' ||
      typeof email !== 'string' ||
      typeof subject !== 'string' ||
      typeof message !== 'string'
    ) {
      res.status(400).json({ error: 'Please complete all required fields.' });
      return;
    }

    const cleanName = name.trim();
    const cleanEmail = email.trim();
    const cleanPhone = typeof phone === 'string' ? phone.trim().slice(0, 32) : '';
    const cleanSubject = subject.trim();
    const cleanMessage = message.trim();

    if (cleanName.length < 2 || cleanName.length > 100) {
      res.status(400).json({ error: 'Name must be between 2 and 100 characters.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 160) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (cleanSubject.length < 2 || cleanSubject.length > 140) {
      res.status(400).json({ error: 'Subject must be between 2 and 140 characters.' });
      return;
    }
    if (cleanMessage.length < 10 || cleanMessage.length > 2000) {
      res.status(400).json({ error: 'Message must be between 10 and 2000 characters.' });
      return;
    }

    const inquiries = readContactInquiries();
    const newEntry: ContactInquiry = {
      id: crypto.randomUUID(),
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      subject: cleanSubject,
      message: cleanMessage,
      createdAt: new Date().toISOString(),
    };
    inquiries.unshift(newEntry);
    writeContactInquiries(inquiries);

    res.status(201).json({
      ok: true,
      message: 'Your inquiry has been received by KB VIJAIN ACADEMY admissions office.',
    });
  });

  // Admin view of contact inquiries
  app.get(
    '/api/contact',
    requireFirebaseAuth,
    requireRole(['admin']),
    (_req: AuthenticatedRequest, res: Response) => {
      const inquiries = readContactInquiries();
      res.json({ inquiries });
    }
  );

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*all', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KB VIJAIN ACADEMY server running on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
