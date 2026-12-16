import type { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';

const PAGE_SIZE = 12;

export async function getEditorialPage(searchParams: URLSearchParams, authorId?: string) {
  const requestedPage = Number(searchParams.get('page') ?? '1');
  const page = Number.isSafeInteger(requestedPage) && requestedPage >= 1 && requestedPage <= 10000
    ? requestedPage
    : 1;
  const platform = searchParams.get('platform');
  const difficulty = searchParams.get('difficulty');
  const search = (searchParams.get('search') ?? searchParams.get('q'))?.trim().slice(0, 100);
  const where: Prisma.EditorialWhereInput = { authorId };

  if (platform && platform !== 'ALL') where.platform = platform;
  if (difficulty && difficulty !== 'ALL') where.difficulty = difficulty;
  if (search) {
    where.OR = [
      { title: { contains: search, mode: 'insensitive' } },
      { summary: { contains: search, mode: 'insensitive' } },
      { content: { contains: search, mode: 'insensitive' } },
      { tags: { has: search } },
      { author: { name: { contains: search, mode: 'insensitive' } } },
    ];
  }

  const rows = await prisma.editorial.findMany({
    where,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE + 1,
    select: {
      id: true,
      authorId: true,
      title: true,
      problemUrl: true,
      platform: true,
      difficulty: true,
      tags: true,
      summary: true,
      createdAt: true,
      author: {
        select: {
          name: true,
          department: true,
          user: { select: { image: true } },
          stats: { select: { totalScore: true } },
        },
      },
      _count: { select: { likes: true, comments: true } },
    },
  });

  const editorials = rows.slice(0, PAGE_SIZE).map(({ author, _count, createdAt, ...editorial }) => {
    const score = author.stats?.totalScore ?? 0;
    return {
      ...editorial,
      problemUrl: editorial.problemUrl ?? '',
      authorName: author.name,
      authorDept: author.department,
      authorAvatar: author.user.image || '/crop_one.png',
      authorLevel: Math.max(1, Math.min(100, Math.floor(score / 500))),
      authorTier: score > 30000 ? 'Phoenix' : score > 10000 ? 'Flame' : score > 2000 ? 'Ember' : 'Spark',
      likesCount: _count.likes,
      commentsCount: _count.comments,
      publishedAt: createdAt.toISOString(),
    };
  });

  return { editorials, page, hasMore: rows.length > PAGE_SIZE };
}
