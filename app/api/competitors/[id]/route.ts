import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { competitors } from '@/lib/db/schema';
import { eq, and } from 'drizzle-orm';

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;

  const [competitor] = await db
    .select()
    .from(competitors)
    .where(and(eq(competitors.id, id), eq(competitors.userId, session.user.id)));

  if (!competitor) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  await db.delete(competitors).where(eq(competitors.id, id));

  return NextResponse.json({ message: 'Deleted' });
}
