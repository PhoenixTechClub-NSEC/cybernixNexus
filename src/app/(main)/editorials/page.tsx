/* eslint-disable @next/next/no-img-element */
'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import type { EditorialPreview, PlatformName } from '@/types';
import { LevelBadge } from '@/features/gamification/components/LevelBadge';
import {
  BookOpen,
  MessageSquare,
  Search,
  Code2,
  ChevronRight,
  Plus,
  Loader2,
  Edit3,
  Trash2,
} from 'lucide-react';

const platforms = ['ALL', 'Codeforces', 'LeetCode', 'CodeChef', 'HackerRank'] as const;

export default function EditorialsPage() {
  const router = useRouter();
  const [editorials, setEditorials] = useState<EditorialPreview[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedPlatform, setSelectedPlatform] = useState<PlatformName | 'ALL'>('ALL');
  const [selectedDiff, setSelectedDiff] = useState<'ALL' | 'Easy' | 'Medium' | 'Hard'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showMyEditorials, setShowMyEditorials] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deletingId, setDeletingId] = useState<string>();
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError('');

    const params = new URLSearchParams({ page: String(page) });
    if (!showMyEditorials) {
      params.set('platform', selectedPlatform);
      params.set('difficulty', selectedDiff);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
    }

    const path = showMyEditorials ? '/api/editorials/my-editorials' : '/api/editorials';
    const timeout = setTimeout(async () => {
      try {
        const response = await fetch(`${path}?${params}`, { signal: controller.signal });
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error('Unable to load editorials.');
        if (controller.signal.aborted) return;
        setEditorials(data.editorials);
        setHasMore(data.hasMore);
      } catch {
        if (!controller.signal.aborted) setError('Unable to load editorials.');
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }, !showMyEditorials && searchQuery.trim() ? 250 : 0);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [showMyEditorials, page, selectedPlatform, selectedDiff, searchQuery, reload]);

  async function handleDeleteEditorial(editorialId: string) {
    if (!confirm('Delete this editorial? This action cannot be undone.')) return;
    setDeletingId(editorialId);
    setDeleteError('');
    try {
      const response = await fetch(`/api/editorials/${editorialId}/delete`, { method: 'DELETE' });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || 'Unable to delete your editorial.');
      if (editorials.length === 1 && page > 1) setPage(page - 1);
      setReload((value) => value + 1);
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'Unable to delete your editorial.');
    } finally {
      setDeletingId(undefined);
    }
  }

  function switchTab(showMine: boolean) {
    setPage(1);
    setDeleteError('');
    setShowMyEditorials(showMine);
  }

  return (
    <div className="space-y-8 pb-12">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-golden-sand/20 text-tomato-jam border border-onyx/12 text-xs font-extrabold uppercase tracking-wider mb-2">
            <BookOpen className="w-3.5 h-3.5 text-tomato-jam" />
            Peer-to-Peer Learning Hub
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-onyx tracking-tight">
            Solution & Editorial Hub
          </h1>
          <p className="text-sm text-onyx/70 mt-1 max-w-2xl">
            A dedicated knowledge base where top coders publish step-by-step problem solutions and tutorials to help junior students learn algorithms faster.
          </p>
        </div>

        <button
          onClick={() => router.push('/editorials/publish')}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-tomato-jam hover:bg-[#D43D42] text-white font-bold text-sm shadow-md shadow-tomato-jam/25 cursor-pointer transition-all active:scale-95 shrink-0"
        >
          <Code2 className="w-4 h-4" />
          <span>Publish New Editorial</span>
        </button>
      </div>

      {/* Editorial tabs */}
        <div className="flex gap-2">
          <button
            onClick={() => {
              switchTab(false);
              setSearchQuery('');
              setSelectedPlatform('ALL');
              setSelectedDiff('ALL');
            }}
            className={`px-4 py-2.5 rounded-xl font-bold text-sm transition-all cursor-pointer ${
              !showMyEditorials
                ? 'bg-onyx text-white shadow-md shadow-onyx/20'
                : 'bg-golden-sand/20 text-onyx hover:bg-golden-sand/40'
            }`}
          >
            <BookOpen className="w-4 h-4 inline mr-2" />
            All Editorials
          </button>
          <button
            onClick={() => switchTab(true)}
            className={`px-4 py-2.5 rounded-xl font-bold text-sm transition-all cursor-pointer ${
              showMyEditorials
                ? 'bg-onyx text-white shadow-md shadow-onyx/20'
                : 'bg-golden-sand/20 text-onyx hover:bg-golden-sand/40'
            }`}
          >
            <Edit3 className="w-4 h-4 inline mr-2" />
            My Editorials
          </button>
        </div>
      {/* Filter Bar - Only show for All Editorials */}
      {!showMyEditorials && (
        <div className="rounded-2xl bg-white border border-onyx/12 p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Platforms */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 custom-scrollbar">
          {platforms.map((platform) => {
            const isActive = selectedPlatform === platform;
            return (
              <button
                key={platform}
                onClick={() => { setPage(1); setSelectedPlatform(platform); }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-onyx text-white shadow-xs'
                    : 'bg-golden-sand/20 text-onyx hover:bg-golden-sand/40'
                }`}
              >
                {platform}
              </button>
            );
          })}
        </div>

        {/* Difficulty & Search */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 bg-golden-sand/12 rounded-lg p-1 text-xs font-semibold border border-onyx/12">
            {(['ALL', 'Easy', 'Medium', 'Hard'] as const).map((diff) => (
              <button
                key={diff}
                onClick={() => { setPage(1); setSelectedDiff(diff); }}
                className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
                  selectedDiff === diff ? 'bg-white text-tomato-jam shadow-2xs' : 'text-onyx/70'
                }`}
              >
                {diff}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-60">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-onyx/70" />
            <input
              type="text"
              aria-label="Search editorials"
              placeholder="Search topic or tag..."
              value={searchQuery}
              onChange={(e) => { setPage(1); setSearchQuery(e.target.value); }}
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-onyx/12 bg-white text-onyx focus:outline-none focus:border-tomato-jam"
            />
          </div>
        </div>
      </div>
      )}

      {/* Editorials List with deferred off-screen rendering */}
      <div className="grid grid-cols-1 gap-6 content-visibility-auto">
        {deleteError && <p role="alert" className="text-sm text-rose-700">{deleteError}</p>}
        {isLoading ? (
          <p role="status" className="text-sm">Loading editorials…</p>
        ) : error ? (
          <p role="alert" className="text-sm">
            {error}{' '}
            <button type="button" className="font-bold underline" onClick={() => setReload((value) => value + 1)}>Try again</button>
          </p>
        ) : showMyEditorials ? (
          editorials.length === 0 ? (
            <div className="p-16 text-center bg-white rounded-3xl border border-onyx/12 space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-golden-sand/20 text-tomato-jam flex items-center justify-center mx-auto">
                <BookOpen className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-black text-onyx">You haven&apos;t published any editorials yet</h3>
                <p className="text-sm text-onyx/70 mt-1">
                  Share your problem-solving insights with the NSEC community today.
                </p>
              </div>
              <button
                onClick={() => router.push('/editorials/publish')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-tomato-jam hover:bg-[#D43D42] text-white font-bold text-xs shadow-md shadow-tomato-jam/25 cursor-pointer transition-all active:scale-95"
              >
                <Plus className="w-4 h-4" />
                <span>Publish Your First Editorial</span>
              </button>
            </div>
          ) : (
            editorials.map((editorial) => (
              <div
                key={editorial.id}
                className="rounded-3xl bg-white border border-onyx/12 p-6 sm:p-8 shadow-sm hover:border-tomato-jam/50 transition-all group"
              >
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-4">
                  <div className="flex-1">
                    {/* Top Bar: Platform, Diff */}
                    <div className="flex flex-wrap items-center gap-2 mb-3">
                      <span className="px-3 py-1 rounded-full bg-golden-sand/20 text-onyx text-xs font-bold">
                        {editorial.platform}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          editorial.difficulty === 'Easy'
                            ? 'bg-golden-sand/20 text-onyx/70'
                            : editorial.difficulty === 'Medium'
                            ? 'bg-golden-sand/20 text-onyx'
                            : 'bg-golden-sand/20 text-tomato-jam'
                        }`}
                      >
                        {editorial.difficulty}
                      </span>
                    </div>

                    {/* Title */}
                    <h3 className="text-xl sm:text-2xl font-black text-onyx group-hover:text-tomato-jam transition-colors cursor-pointer" onClick={() => router.push(`/editorials/${editorial.id}`)}>
                      {editorial.title}
                    </h3>

                    {/* Summary */}
                    <p className="text-sm text-onyx/70 mt-2 leading-relaxed">
                      {editorial.summary}
                    </p>

                    {/* Tags */}
                    <div className="flex flex-wrap gap-1.5 mt-3">
                      {editorial.tags.map((tag) => (
                        <span
                          key={tag}
                          className="text-[11px] font-medium px-2.5 py-0.5 rounded-lg bg-golden-sand/15 text-onyx border border-onyx/12"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Edit/Delete Actions */}
                  <div className="flex items-center gap-2 sm:ml-4 shrink-0">
                    <button
                      onClick={() => router.push(`/editorials/${editorial.id}/edit`)}
                      className="p-2.5 rounded-lg hover:bg-golden-sand/20 text-onyx/70 hover:text-onyx transition-colors cursor-pointer"
                      title="Edit Editorial"
                    >
                      <Edit3 className="w-5 h-5" />
                    </button>
                    <button
                      onClick={() => handleDeleteEditorial(editorial.id)}
                      disabled={Boolean(deletingId)}
                      className="p-2.5 rounded-lg hover:bg-rose-50 text-onyx/70 hover:text-rose-600 transition-colors cursor-pointer disabled:opacity-50"
                      title="Delete Editorial"
                    >
                      {deletingId === editorial.id ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                      ) : (
                        <Trash2 className="w-5 h-5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Footer */}
                <div className="pt-4 border-t border-onyx/12 flex items-center justify-between text-xs text-onyx/70">
                  <div className="flex items-center gap-4">
                    <span>{editorial.likesCount} likes</span>
                    <span>{editorial.commentsCount} comments</span>
                  </div>
                  <button
                    onClick={() => router.push(`/editorials/${editorial.id}`)}
                    className="inline-flex items-center gap-1 text-tomato-jam font-bold hover:underline"
                  >
                    View <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )
        ) : (
          editorials.length === 0 ? (
            <div className="p-16 text-center bg-white rounded-3xl border border-onyx/12 space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-golden-sand/20 text-tomato-jam flex items-center justify-center mx-auto">
                <BookOpen className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-black text-onyx">No editorials found matching your filters</h3>
                <p className="text-sm text-onyx/70 mt-1">
                  Be the first coder at NSEC to publish a solution for this topic or algorithm!
                </p>
              </div>
              <button
                onClick={() => router.push('/editorials/publish')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-tomato-jam hover:bg-[#D43D42] text-white font-bold text-xs shadow-md shadow-tomato-jam/25 cursor-pointer transition-all active:scale-95"
              >
                <Plus className="w-4 h-4" />
                <span>Publish First Solution</span>
              </button>
            </div>
          ) : (
            editorials.map((editorial) => {
              return (
                <div
                  key={editorial.id}
                  onClick={() => router.push(`/editorials/${editorial.id}`)}
                  className="rounded-3xl bg-white border border-onyx/12 p-6 sm:p-8 shadow-sm hover:border-tomato-jam/50 transition-all cursor-pointer group flex flex-col justify-between gpu-accelerated"
                >
                  <div>
                    {/* Top Bar: Platform, Diff, Author */}
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                      <div className="flex items-center gap-2">
                        <span className="px-3 py-1 rounded-full bg-golden-sand/20 text-onyx text-xs font-bold">
                          {editorial.platform}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                            editorial.difficulty === 'Easy'
                              ? 'bg-golden-sand/20 text-onyx/70'
                              : editorial.difficulty === 'Medium'
                              ? 'bg-golden-sand/20 text-onyx'
                              : 'bg-golden-sand/20 text-tomato-jam'
                          }`}
                        >
                          {editorial.difficulty}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <img
                          src={editorial.authorAvatar}
                          alt={editorial.authorName}
                          className="w-7 h-7 rounded-full object-cover ring-2 ring-tomato-jam/30"
                          loading="lazy"
                        />
                        <span className="text-xs font-bold text-onyx">
                          {editorial.authorName}
                        </span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-golden-sand/20 text-tomato-jam border border-onyx/12">
                          {editorial.authorDept}
                        </span>
                        <LevelBadge
                          level={editorial.authorLevel}
                          tier={editorial.authorTier}
                          size="sm"
                        />
                      </div>
                    </div>

                    {/* Title & Summary */}
                    <h3 className="text-xl sm:text-2xl font-black text-onyx group-hover:text-tomato-jam transition-colors">
                      {editorial.title}
                    </h3>
                    <p className="text-sm text-onyx/70 mt-2 leading-relaxed">
                      {editorial.summary}
                    </p>

                    {/* Tags */}
                    <div className="flex flex-wrap gap-1.5 mt-4">
                      {editorial.tags.map((tag) => (
                        <span
                          key={tag}
                          className="text-[11px] font-medium px-2.5 py-0.5 rounded-lg bg-golden-sand/15 text-onyx border border-onyx/12"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Footer bar: Comments, Read Tutorial CTA */}
                  <div className="mt-6 pt-4 border-t border-onyx/12 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-onyx/70">
                        <MessageSquare className="w-4 h-4 text-onyx/70" />
                        <span>{editorial.commentsCount} comments</span>
                      </div>

                      <span className="text-xs text-onyx/70">{new Date(editorial.publishedAt).toLocaleDateString()}</span>
                    </div>

                    <span className="inline-flex items-center gap-1 text-xs font-bold text-tomato-jam group-hover:underline mr-[2px]">
                      Read Complete Tutorial <ChevronRight className="w-4 h-4" />
                    </span>
                  </div>
                </div>
              );
            })
          )
        )}
      </div>

      {!isLoading && !error && (page > 1 || hasMore) && (
        <nav className="flex flex-wrap items-center justify-center gap-4 text-sm" aria-label="Editorial pages">
          <button type="button" className="rounded-xl bg-white px-4 py-2 disabled:opacity-50" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          <span>Page {page}</span>
          <button type="button" className="rounded-xl bg-white px-4 py-2 disabled:opacity-50" disabled={!hasMore} onClick={() => setPage(page + 1)}>
            Next
          </button>
        </nav>
      )}
    </div>
  );
}
