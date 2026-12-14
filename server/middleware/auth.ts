import type { Request, Response, NextFunction } from 'express';
import { getDb } from '../db/database.ts';

export interface AuthenticatedUser {
  id: string;
  phone: string;
  email?: string;
  role: 'SUPER_ADMIN' | 'LOAN_OFFICER' | 'FINANCE_OFFICER' | 'SUPPORT' | 'CUSTOMER';
  status: string;
  name?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export async function authenticateToken(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers['authorization'];
  const userId = req.headers['x-user-id'] as string;

  // We support session via X-User-Id or Bearer token (where token is user ID or simulated session token)
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : userId;

  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }

  try {
    let db = await getDb();
    let query = db.exec(
      `SELECT u.id, u.phone, u.email, u.role, u.status, p.full_name
       FROM users u
       LEFT JOIN customer_profiles p ON u.id = p.user_id
       WHERE u.id = ?`,
      [token]
    );

    if (query.length === 0 || query[0].values.length === 0) {
      db = await getDb(true);
      query = db.exec(
        `SELECT u.id, u.phone, u.email, u.role, u.status, p.full_name
         FROM users u
         LEFT JOIN customer_profiles p ON u.id = p.user_id
         WHERE u.id = ?`,
        [token]
      );
    }

    if (query.length === 0 || query[0].values.length === 0) {
      return res.status(401).json({ error: 'Invalid or expired session. Please login again.' });
    }

    const row = query[0].values[0];
    const status = row[4] as string;
    if (status !== 'ACTIVE') {
      return res.status(403).json({ error: 'Account is suspended or inactive.' });
    }

    req.user = {
      id: row[0] as string,
      phone: row[1] as string,
      email: (row[2] as string) || undefined,
      role: row[3] as any,
      status: status,
      name: (row[5] as string) || undefined,
    };

    next();
  } catch (err: any) {
    res.status(500).json({ error: 'Authentication server failure' });
  }
}

export function requireRole(allowedRoles: Array<'SUPER_ADMIN' | 'LOAN_OFFICER' | 'FINANCE_OFFICER' | 'SUPPORT' | 'CUSTOMER'>) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized. Sign in required.' });
    }

    // SUPER_ADMIN has master override
    if (req.user.role === 'SUPER_ADMIN' || allowedRoles.includes(req.user.role)) {
      return next();
    }

    return res.status(403).json({
      error: `Access Denied. Your role (${req.user.role}) does not have permission for this resource.`
    });
  };
}

export async function logAuditAction(
  userId: string,
  adminName: string,
  userRole: string,
  action: string,
  entity: string,
  entityId: string,
  previousValue: string | null = null,
  newValue: string | null = null,
  ipAddress: string = '127.0.0.1'
) {
  try {
    const db = await getDb();
    const id = `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const now = new Date().toISOString();

    db.run(
      `INSERT INTO audit_logs (id, user_id, admin_name, user_role, action, entity, entity_id, previous_value, new_value, ip_address, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, userId, adminName, userRole, action, entity, entityId, previousValue, newValue, ipAddress, now]
    );
  } catch (err) {
    console.error('Audit log write error:', err);
  }
}
