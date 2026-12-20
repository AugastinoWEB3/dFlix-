import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bell,
  Crown,
  Edit3,
  Eye,
  EyeOff,
  Image as ImageIcon,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Shield,
  ShieldAlert,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../ConfirmDialog';
import { MediaImage } from '../MediaImage';
import { MediaUploadField } from '../MediaUploadField';
import { BOOTSTRAP_ADMIN_EMAILS } from '../../lib/firebase';
import {
  assignAdminRole,
  computeVipExpiryDate,
  createNotification,
  deleteCategory,
  deleteComment,
  deleteGenre,
  deleteHeroBanner,
  deleteNotification,
  deleteVipPlan,
  moderateComment,
  removeAdminRole,
  saveCategory,
  saveGenre,
  saveHeroBanner,
  saveSystemConfig,
  saveVipPlan,
  updateUserVipByAdmin,
} from '../../services/firestoreService';
import {
  deleteDeltaCloudComment,
  fetchAllDeltaCloudCommentsForAdmin,
  fetchDeltaRewardedAdConfig,
  fetchDeltaUsersForAdmin,
  moderateDeltaCloudComment,
  saveDeltaRewardedAdConfig,
} from '../../services/deltaAuthService';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n/i18nContext';
import type {
  AdminRecord,
  AdminRole,
  CategoryItem,
  CommentItem,
  ContentStatus,
  DeltaAuthRecord,
  GenreItem,
  HeroBanner,
  Movie,
  NewsArticle,
  NotificationItem,
  Series,
  SystemConfig,
  UserProfile,
  VideoItem,
  VipBillingCycle,
  VipPlan,
  VipStatus,
} from '../../types';

const inputCls =
  'w-full rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#0B0B0B] px-3 py-2 text-sm text-[#081F16] dark:text-white focus:border-[#FF7A00] focus:outline-none';

// =============================================================================
// HERO BANNERS MANAGER
// =============================================================================
export const HeroBannersPanel: React.FC<{
  banners: HeroBanner[];
  movies: Movie[];
  series: Series[];
  videos: VideoItem[];
  news: NewsArticle[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}> = ({ banners, movies, series, videos, news, onRefresh, onNotify }) => {
  const { t } = useI18n();
  const [modal, setModal] = useState<{ open: boolean; editing: HeroBanner | null }>({ open: false, editing: null });
  const [deleteTarget, setDeleteTarget] = useState<HeroBanner | null>(null);
  const [saving, setSaving] = useState(false);

  const [contentType, setContentType] = useState<HeroBanner['contentType']>('movie');
  const [contentId, setContentId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [backdropUrl, setBackdropUrl] = useState('');
  const [category, setCategory] = useState('');
  const [genre, setGenre] = useState('');
  const [releaseYear, setReleaseYear] = useState(new Date().getFullYear());
  const [contentRating, setContentRating] = useState('');
  const [ctaLabel, setCtaLabel] = useState('Watch Now');
  const [ctaUrl, setCtaUrl] = useState('');
  const [displayOrder, setDisplayOrder] = useState(1);
  const [isActive, setIsActive] = useState(true);

  const openForm = (editing: HeroBanner | null) => {
    if (editing) {
      setContentType(editing.contentType);
      setContentId(editing.contentId);
      setTitle(editing.title);
      setDescription(editing.description);
      setBackdropUrl(editing.backdropUrl);
      setCategory(editing.category);
      setGenre(editing.genre);
      setReleaseYear(editing.releaseYear);
      setContentRating(editing.contentRating);
      setCtaLabel(editing.ctaLabel || 'Watch Now');
      setCtaUrl(editing.ctaUrl || '');
      setDisplayOrder(editing.displayOrder);
      setIsActive(editing.isActive);
    } else {
      setContentType('movie');
      setContentId('');
      setTitle('');
      setDescription('');
      setBackdropUrl('');
      setCategory('Originals');
      setGenre('');
      setReleaseYear(new Date().getFullYear());
      setContentRating('');
      setCtaLabel('Watch Now');
      setCtaUrl('');
      setDisplayOrder(banners.length + 1);
      setIsActive(true);
    }
    setModal({ open: true, editing });
  };

  const applySelectedItem = (type: HeroBanner['contentType'], id: string) => {
    setContentId(id);
    if (!id) return;
    if (type === 'movie') {
      const m = movies.find((x) => x.id === id);
      if (m) {
        setTitle(m.title);
        setDescription(m.description.slice(0, 240));
        setBackdropUrl(m.backdropUrl || m.posterUrl);
        setCategory(m.category);
        setGenre(m.genre);
        setReleaseYear(m.releaseYear);
        setContentRating(m.contentRating);
        setCtaLabel('Watch Now');
      }
    } else if (type === 'series') {
      const s = series.find((x) => x.id === id);
      if (s) {
        setTitle(s.title);
        setDescription(s.description.slice(0, 240));
        setBackdropUrl(s.backdropUrl || s.posterUrl);
        setCategory(s.category);
        setGenre(s.genre);
        setReleaseYear(s.releaseYear);
        setContentRating(s.contentRating);
        setCtaLabel('Watch Now');
      }
    } else if (type === 'video') {
      const v = videos.find((x) => x.id === id);
      if (v) {
        setTitle(v.title);
        setDescription(v.description.slice(0, 240));
        setBackdropUrl(v.thumbnailUrl);
        setCategory(v.category);
        setGenre(v.genre);
        setReleaseYear(Number((v.uploadDate || '').slice(0, 4)) || new Date().getFullYear());
        setContentRating(v.contentRating);
        setCtaLabel('Watch Now');
      }
    } else if (type === 'news') {
      const n = news.find((x) => x.id === id);
      if (n) {
        setTitle(n.headline);
        setDescription(n.summary.slice(0, 240));
        setBackdropUrl(n.coverImageUrl);
        setCategory(n.category);
        setGenre('News');
        setReleaseYear(Number((n.publishedDate || '').slice(0, 4)) || new Date().getFullYear());
        setContentRating('');
        setCtaLabel('Read Article');
      }
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await saveHeroBanner(
        {
          title,
          description,
          backdropUrl,
          contentType,
          contentId,
          category,
          genre,
          releaseYear: Number(releaseYear) || new Date().getFullYear(),
          contentRating,
          ctaLabel: ctaLabel || 'Watch Now',
          ctaUrl,
          displayOrder: Number(displayOrder) || 1,
          isActive,
        },
        modal.editing?.id
      );
      setModal({ open: false, editing: null });
      await onRefresh();
      onNotify('Hero banner saved and synced with Home Page.');
    } finally {
      setSaving(false);
    }
  };

  const handleReorder = async (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= banners.length) return;
    const a = banners[index];
    const b = banners[target];
    await Promise.all([
      saveHeroBanner({ ...a, displayOrder: target + 1 }, a.id),
      saveHeroBanner({ ...b, displayOrder: index + 1 }, b.id),
    ]);
    await onRefresh();
    onNotify('Hero banner slide order updated.');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold">{t('admin.hero')}</h2>
          <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3]">
            Control featured slides inside the automatic Home Page hero carousel.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openForm(null)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-xs font-semibold self-start"
        >
          <Plus className="w-4 h-4" />
          Add Hero Slide
        </button>
      </div>

      {banners.length === 0 ? (
        <div className="rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] p-12 text-center space-y-2">
          <ImageIcon className="w-8 h-8 text-[#FF7A00] mx-auto" />
          <p className="text-sm font-semibold">No hero slides configured</p>
          <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3]">
            Pick any movie, series, video, news story, or custom promotional banner to feature on the Home Page.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {banners.map((b, idx) => (
            <div
              key={b.id}
              className="rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] p-3.5 flex flex-col md:flex-row md:items-center gap-4"
            >
              <div className="w-full md:w-48 aspect-video rounded-lg overflow-hidden shrink-0 bg-[#081F16] dark:bg-[#111111]">
                <MediaImage src={b.backdropUrl} alt={b.title} className="w-full h-full object-cover" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#3A5448] dark:text-[#B3B3B3] tabular-nums">
                  <span className="font-mono font-bold text-[#FF7A00]">Slide #{idx + 1}</span>
                  <span>·</span>
                  <span className="uppercase font-semibold">{b.contentType}</span>
                  {b.genre && (
                    <>
                      <span>·</span>
                      <span>{b.genre}</span>
                    </>
                  )}
                  <span>·</span>
                  <span className={b.isActive ? 'text-green-600 dark:text-green-400 font-semibold' : 'font-semibold'}>
                    {b.isActive ? 'Active' : 'Hidden'}
                  </span>
                </div>
                <h3 className="font-display text-base font-bold truncate">{b.title}</h3>
                <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3] line-clamp-2">{b.description}</p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => void handleReorder(idx, -1)}
                  className="p-1.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00] disabled:opacity-30"
                  title="Move earlier"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === banners.length - 1}
                  onClick={() => void handleReorder(idx, 1)}
                  className="p-1.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00] disabled:opacity-30"
                  title="Move later"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await saveHeroBanner({ ...b, isActive: !b.isActive }, b.id);
                    await onRefresh();
                    onNotify(`Slide "${b.title}" ${!b.isActive ? 'activated' : 'hidden'}.`);
                  }}
                  className="p-1.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00]"
                  title={b.isActive ? 'Hide slide' : 'Activate slide'}
                >
                  {b.isActive ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => openForm(b)}
                  className="p-1.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00]"
                  title={t('action.edit')}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(b)}
                  className="p-1.5 rounded-lg border border-red-500/30 text-red-500 hover:bg-red-500/10"
                  title={t('action.delete')}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {modal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm" role="dialog" aria-modal="true">
          <form
            onSubmit={(e) => void handleSave(e)}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl bg-[#FFFFFF] dark:bg-[#181818] border border-[#DDE4E0] dark:border-[#2A2A2A] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#DDE4E0] dark:border-[#2A2A2A] pb-3">
              <h3 className="font-display text-lg font-bold">
                {modal.editing ? 'Edit Hero Slide' : 'Create Hero Slide'}
              </h3>
              <button type="button" onClick={() => setModal({ open: false, editing: null })} className="p-1.5 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label className="text-xs font-semibold">Target Type</label>
                <select
                  value={contentType}
                  onChange={(e) => {
                    const next = e.target.value as HeroBanner['contentType'];
                    setContentType(next);
                    setContentId('');
                  }}
                  className={inputCls}
                >
                  <option value="movie">Movie</option>
                  <option value="series">TV Series</option>
                  <option value="video">Video</option>
                  <option value="news">News Article</option>
                  <option value="promo">Custom Promo</option>
                </select>
              </div>

              {contentType !== 'promo' ? (
                <div className="space-y-1">
                  <label className="text-xs font-semibold">Pick Existing Content (Auto-fills)</label>
                  <select
                    value={contentId}
                    onChange={(e) => applySelectedItem(contentType, e.target.value)}
                    className={inputCls}
                  >
                    <option value="">-- Select --</option>
                    {contentType === 'movie' && movies.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
                    {contentType === 'series' && series.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
                    {contentType === 'video' && videos.map((v) => <option key={v.id} value={v.id}>{v.title}</option>)}
                    {contentType === 'news' && news.map((n) => <option key={n.id} value={n.id}>{n.headline}</option>)}
                  </select>
                </div>
              ) : (
                <div className="space-y-1">
                  <label className="text-xs font-semibold">Promo Link URL (optional)</label>
                  <input value={ctaUrl} onChange={(e) => setCtaUrl(e.target.value)} placeholder="https://..." className={inputCls} />
                </div>
              )}

              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-semibold">Slide Title *</label>
                <input required value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} />
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-semibold">Short Description</label>
                <textarea rows={2} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} className={inputCls} />
              </div>
              <div className="sm:col-span-2">
                <MediaUploadField
                  label="Landscape Backdrop Image (16:9)"
                  value={backdropUrl}
                  onChange={setBackdropUrl}
                  kind="image"
                  folder="hero"
                  previewAspect="landscape"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Category</label>
                <input value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Genre</label>
                <input value={genre} onChange={(e) => setGenre(e.target.value)} className={inputCls} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Release Year</label>
                <input type="number" min={1900} max={2100} value={releaseYear} onChange={(e) => setReleaseYear(Number(e.target.value))} className={inputCls} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Rating</label>
                <input value={contentRating} onChange={(e) => setContentRating(e.target.value)} placeholder="PG-13, TV-14..." className={inputCls} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Primary Button Label</label>
                <input value={ctaLabel} onChange={(e) => setCtaLabel(e.target.value)} className={inputCls} />
              </div>
              <div className="flex items-center gap-4 pt-5 text-xs">
                <label className="inline-flex items-center gap-2 font-semibold">
                  <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="accent-[#FF7A00]" />
                  Active in carousel
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-3 border-t border-[#DDE4E0] dark:border-[#2A2A2A]">
              <button type="button" onClick={() => setModal({ open: false, editing: null })} className="px-4 py-2 rounded-lg text-xs font-semibold border border-[#DDE4E0] dark:border-[#2A2A2A]">
                {t('action.cancel')}
              </button>
              <button type="submit" disabled={saving} className="px-5 py-2 rounded-lg text-xs font-semibold bg-[#FF7A00] text-white hover:bg-[#E56D00] disabled:opacity-50">
                {saving ? t('action.saving') : t('action.save')}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete slide "${deleteTarget?.title}"?`}
        message={t('admin.confirmDeleteBody')}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteHeroBanner(deleteTarget.id);
          setDeleteTarget(null);
          await onRefresh();
          onNotify('Hero slide deleted.');
        }}
      />
    </div>
  );
};

// =============================================================================
// CATEGORIES & GENRES MANAGER
// =============================================================================
export const TaxonomyPanel: React.FC<{
  mode: 'categories' | 'genres';
  categories: CategoryItem[];
  genres: GenreItem[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}> = ({ mode, categories, genres, onRefresh, onNotify }) => {
  const { t } = useI18n();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [scope, setScope] = useState<CategoryItem['scope']>('all');
  const [description, setDescription] = useState('');
  const [sortOrder, setSortOrder] = useState(1);
  const [status, setStatus] = useState<ContentStatus>('published');
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<{ id: string; name: string } | null>(null);

  const reset = () => {
    setEditingId(null);
    setName('');
    setScope('all');
    setDescription('');
    setSortOrder((mode === 'categories' ? categories.length : genres.length) + 1);
    setStatus('published');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      if (mode === 'categories') {
        await saveCategory({ name, scope, description, sortOrder: Number(sortOrder) || 0, status }, editingId || undefined);
        onNotify(editingId ? 'Category updated.' : 'Category created.');
      } else {
        await saveGenre({ name, description, sortOrder: Number(sortOrder) || 0, status }, editingId || undefined);
        onNotify(editingId ? 'Genre updated.' : 'Genre created.');
      }
      reset();
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid lg:grid-cols-12 gap-5">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="lg:col-span-4 rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] p-5 space-y-3.5 self-start"
      >
        <h3 className="font-display text-base font-bold">
          {editingId ? `Edit ${mode === 'categories' ? 'Category' : 'Genre'}` : `Add ${mode === 'categories' ? 'Category' : 'Genre'}`}
        </h3>
        <div className="space-y-1">
          <label className="text-xs font-semibold">Name *</label>
          <input required value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
        </div>
        {mode === 'categories' && (
          <div className="space-y-1">
            <label className="text-xs font-semibold">Applies To</label>
            <select value={scope} onChange={(e) => setScope(e.target.value as CategoryItem['scope'])} className={inputCls}>
              <option value="all">All Modules</option>
              <option value="movie">Movies</option>
              <option value="series">TV Series</option>
              <option value="video">Videos</option>
              <option value="news">News</option>
            </select>
          </div>
        )}
        <div className="space-y-1">
          <label className="text-xs font-semibold">Description</label>
          <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className={inputCls} />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <label className="text-xs font-semibold">Order</label>
            <input type="number" min={0} max={1000} value={sortOrder} onChange={(e) => setSortOrder(Number(e.target.value))} className={inputCls} />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold">{t('admin.status')}</label>
            <select value={status} onChange={(e) => setStatus(e.target.value as ContentStatus)} className={inputCls}>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="unpublished">Unpublished</option>
            </select>
          </div>
        </div>
        <div className="flex items-center gap-2 pt-1">
          <button type="submit" disabled={saving} className="flex-1 py-2 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-xs font-semibold disabled:opacity-50">
            {saving ? t('action.saving') : editingId ? t('action.save') : t('action.create')}
          </button>
          {editingId && (
            <button type="button" onClick={reset} className="px-3 py-2 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] text-xs font-semibold">
              Cancel
            </button>
          )}
        </div>
      </form>

      <div className="lg:col-span-8 rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#DDE4E0] dark:border-[#2A2A2A]">
          <h3 className="font-display text-base font-bold capitalize">
            {mode} ({mode === 'categories' ? categories.length : genres.length})
          </h3>
        </div>
        <div className="divide-y divide-[#DDE4E0] dark:divide-[#2A2A2A]/70">
          {(mode === 'categories' ? categories : genres).length === 0 ? (
            <p className="p-8 text-center text-xs text-[#3A5448] dark:text-[#B3B3B3]">{t('admin.noRecords')}</p>
          ) : mode === 'categories' ? (
            categories.map((c) => (
              <div key={c.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold text-sm">{c.name}</p>
                  <p className="text-[11px] text-[#3A5448] dark:text-[#B3B3B3] tabular-nums">
                    Scope: <span className="uppercase">{c.scope}</span> · Order {c.sortOrder} · {c.status}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(c.id);
                      setName(c.name);
                      setScope(c.scope);
                      setDescription(c.description);
                      setSortOrder(c.sortOrder);
                      setStatus(c.status);
                    }}
                    className="p-1.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00]"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteId({ id: c.id, name: c.name })}
                    className="p-1.5 rounded-lg border border-red-500/30 text-red-500 hover:bg-red-500/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          ) : (
            genres.map((g) => (
              <div key={g.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold text-sm">{g.name}</p>
                  <p className="text-[11px] text-[#3A5448] dark:text-[#B3B3B3] tabular-nums">
                    /{g.slug} · Order {g.sortOrder} · {g.status}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(g.id);
                      setName(g.name);
                      setDescription(g.description);
                      setSortOrder(g.sortOrder);
                      setStatus(g.status);
                    }}
                    className="p-1.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00]"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteId({ id: g.id, name: g.name })}
                    className="p-1.5 rounded-lg border border-red-500/30 text-red-500 hover:bg-red-500/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteId)}
        title={`Delete "${deleteId?.name}"?`}
        message={t('admin.confirmDeleteBody')}
        onCancel={() => setDeleteId(null)}
        onConfirm={async () => {
          if (!deleteId) return;
          if (mode === 'categories') await deleteCategory(deleteId.id);
          else await deleteGenre(deleteId.id);
          setDeleteId(null);
          await onRefresh();
          onNotify(`Deleted "${deleteId.name}".`);
        }}
      />
    </div>
  );
};

// =============================================================================
// NOTIFICATIONS PUBLISHER
// =============================================================================
export const NotificationsPanel: React.FC<{
  notifications: NotificationItem[];
  movies: Movie[];
  series: Series[];
  videos: VideoItem[];
  news: NewsArticle[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}> = ({ notifications, movies, series, videos, news, onRefresh, onNotify }) => {
  const { t, formatDate } = useI18n();
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [type, setType] = useState<NotificationItem['type']>('announcement');
  const [contentType, setContentType] = useState('');
  const [contentId, setContentId] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<NotificationItem | null>(null);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    setSaving(true);
    try {
      await createNotification({
        title,
        message,
        type,
        contentType,
        contentId,
        imageUrl,
        status: 'published',
      });
      setTitle('');
      setMessage('');
      setContentId('');
      setImageUrl('');
      await onRefresh();
      onNotify('In-app notification published.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid lg:grid-cols-12 gap-5">
      <form
        onSubmit={(e) => void handleSend(e)}
        className="lg:col-span-5 rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] p-5 space-y-3.5 self-start"
      >
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-[#FF7A00]" />
          <h3 className="font-display text-base font-bold">Send In-App Notification</h3>
        </div>
        <div className="space-y-1">
          <label className="text-xs font-semibold">Alert Type</label>
          <select value={type} onChange={(e) => setType(e.target.value as NotificationItem['type'])} className={inputCls}>
            <option value="announcement">Platform Announcement</option>
            <option value="new_movie">New Movie</option>
            <option value="new_series">New Series</option>
            <option value="new_season">New Season</option>
            <option value="new_episode">New Episode</option>
            <option value="new_video">New Video</option>
            <option value="news">News Release</option>
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <label className="text-xs font-semibold">Link Target</label>
            <select
              value={contentType}
              onChange={(e) => {
                setContentType(e.target.value);
                setContentId('');
              }}
              className={inputCls}
            >
              <option value="">None</option>
              <option value="movie">Movie</option>
              <option value="series">Series</option>
              <option value="video">Video</option>
              <option value="news">News</option>
            </select>
          </div>
          {contentType && (
            <div className="space-y-1">
              <label className="text-xs font-semibold">Select Title</label>
              <select
                value={contentId}
                onChange={(e) => {
                  const id = e.target.value;
                  setContentId(id);
                  if (contentType === 'movie') {
                    const m = movies.find((x) => x.id === id);
                    if (m) setImageUrl(m.backdropUrl || m.posterUrl);
                  } else if (contentType === 'series') {
                    const s = series.find((x) => x.id === id);
                    if (s) setImageUrl(s.backdropUrl || s.posterUrl);
                  } else if (contentType === 'video') {
                    const v = videos.find((x) => x.id === id);
                    if (v) setImageUrl(v.thumbnailUrl);
                  } else if (contentType === 'news') {
                    const n = news.find((x) => x.id === id);
                    if (n) setImageUrl(n.coverImageUrl);
                  }
                }}
                className={inputCls}
              >
                <option value="">-- Choose --</option>
                {contentType === 'movie' && movies.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
                {contentType === 'series' && series.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
                {contentType === 'video' && videos.map((v) => <option key={v.id} value={v.id}>{v.title}</option>)}
                {contentType === 'news' && news.map((n) => <option key={n.id} value={n.id}>{n.headline}</option>)}
              </select>
            </div>
          )}
        </div>
        <div className="space-y-1">
          <label className="text-xs font-semibold">Title *</label>
          <input required maxLength={180} value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-semibold">Message *</label>
          <textarea required rows={3} maxLength={800} value={message} onChange={(e) => setMessage(e.target.value)} className={inputCls} />
        </div>
        <MediaUploadField label="Optional Thumbnail" value={imageUrl} onChange={setImageUrl} kind="image" folder="notifications" />
        <button
          type="submit"
          disabled={saving}
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-xs font-semibold disabled:opacity-50"
        >
          <Send className="w-3.5 h-3.5" />
          {saving ? t('action.saving') : 'Publish Notification'}
        </button>
      </form>

      <div className="lg:col-span-7 rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#DDE4E0] dark:border-[#2A2A2A]">
          <h3 className="font-display text-base font-bold">Sent Notifications ({notifications.length})</h3>
        </div>
        <div className="divide-y divide-[#DDE4E0] dark:divide-[#2A2A2A]/70">
          {notifications.length === 0 ? (
            <p className="p-8 text-center text-xs text-[#3A5448] dark:text-[#B3B3B3]">{t('admin.noRecords')}</p>
          ) : (
            notifications.map((n) => (
              <div key={n.id} className="p-4 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] text-[#FF7A00] font-semibold uppercase">
                    {n.type.replace('_', ' ')} · {n.createdAt?.toDate ? formatDate(n.createdAt.toDate()) : 'Just now'}
                  </p>
                  <p className="font-semibold text-sm mt-0.5">{n.title}</p>
                  <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3] mt-0.5">{n.message}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(n)}
                  className="p-1.5 rounded-lg border border-red-500/30 text-red-500 hover:bg-red-500/10 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete notification?"
        message={t('admin.confirmDeleteBody')}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteNotification(deleteTarget.id);
          setDeleteTarget(null);
          await onRefresh();
          onNotify('Notification deleted.');
        }}
      />
    </div>
  );
};

// =============================================================================
// COMMENTS MODERATION QUEUE
// =============================================================================
export const CommentsModerationPanel: React.FC<{
  comments: CommentItem[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}> = ({ comments, onRefresh, onNotify }) => {
  const { getAdminBearerToken, isContentAdmin } = useAuth();
  const { t, formatDate } = useI18n();
  const [filter, setFilter] = useState<'all' | 'visible' | 'hidden'>('all');
  const [deleteTarget, setDeleteTarget] = useState<CommentItem | null>(null);
  const [deltaComments, setDeltaComments] = useState<CommentItem[]>([]);

  const loadDeltaComments = useCallback(async () => {
    if (!isContentAdmin) return;
    try {
      const token = await getAdminBearerToken();
      if (!token) return;
      const items = await fetchAllDeltaCloudCommentsForAdmin(token);
      setDeltaComments(items.map((item) => ({ ...item, source: 'delta_cloud' as const })));
    } catch {
      // Keep Firestore comments available even if backend is unreachable
    }
  }, [getAdminBearerToken, isContentAdmin]);

  useEffect(() => {
    void loadDeltaComments();
  }, [loadDeltaComments]);

  const combinedComments = useMemo(() => {
    const map = new Map<string, CommentItem>();
    comments.forEach((c) => map.set(c.id, { ...c, source: c.source || 'firestore' }));
    deltaComments.forEach((c) => map.set(c.id, { ...c, source: 'delta_cloud' }));
    return Array.from(map.values()).sort((a, b) => {
      const getMs = (item: CommentItem) => {
        const ts = item.createdAt as unknown as { toMillis?: () => number; seconds?: number } | null;
        if (ts && typeof ts.toMillis === 'function') return ts.toMillis();
        if (ts && typeof ts.seconds === 'number') return ts.seconds * 1000;
        if (item.createdAtIso) {
          const parsed = Date.parse(item.createdAtIso);
          if (!Number.isNaN(parsed)) return parsed;
        }
        return 0;
      };
      return getMs(b) - getMs(a);
    });
  }, [comments, deltaComments]);

  const shown = useMemo(
    () => (filter === 'all' ? combinedComments : combinedComments.filter((c) => c.status === filter)),
    [combinedComments, filter]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold">{t('admin.comments')}</h2>
          <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3] tabular-nums">
            {combinedComments.length} total comments
          </p>
        </div>
        <div className="inline-flex p-1 rounded-lg bg-[#F4F6F5] dark:bg-[#181818] border border-[#DDE4E0] dark:border-[#2A2A2A]">
          {(['all', 'visible', 'hidden'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilter(st)}
              className={`px-3 py-1 rounded-md text-xs font-semibold capitalize ${
                filter === st ? 'bg-[#FF7A00] text-white' : 'text-[#3A5448] dark:text-[#B3B3B3]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] divide-y divide-[#DDE4E0] dark:divide-[#2A2A2A]/70">
        {shown.length === 0 ? (
          <div className="p-12 text-center space-y-2 text-xs text-[#3A5448] dark:text-[#B3B3B3]">
            <MessageSquare className="w-7 h-7 text-[#FF7A00] mx-auto" />
            <p>{t('admin.noRecords')}</p>
          </div>
        ) : (
          shown.map((c) => (
            <div key={c.id} className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold">{c.authorName}</span>
                  {(c.authorUid || c.authorDid) && (
                    <span className="text-[11px] font-mono text-[#3A5448] dark:text-[#B3B3B3]">
                      {c.authorUid ? `UID: ${c.authorUid}` : `DID: ${c.authorDid}`}
                    </span>
                  )}
                  <span className="text-[#3A5448] dark:text-[#B3B3B3]">
                    on <span className="uppercase">{c.contentType}</span> ·{' '}
                    {c.createdAt?.toDate
                      ? formatDate(c.createdAt.toDate())
                      : c.createdAtIso
                        ? formatDate(c.createdAtIso)
                        : ''}
                  </span>
                  {c.source === 'delta_cloud' && (
                    <span className="text-[10px] font-mono uppercase text-[#FF7A00]">Delta</span>
                  )}
                  <span
                    className={`text-[11px] font-semibold uppercase ${
                      c.status === 'visible' ? 'text-green-600 dark:text-green-400' : 'text-[#FF7A00]'
                    }`}
                  >
                    {c.status}
                  </span>
                </div>
                <p className="text-sm text-[#081F16] dark:text-[#FFFFFF] whitespace-pre-wrap">{c.body}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    const next = c.status === 'visible' ? 'hidden' : 'visible';
                    try {
                      if (c.source === 'delta_cloud') {
                        const token = await getAdminBearerToken();
                        if (!token) throw new Error('Administrator authorization required.');
                        await moderateDeltaCloudComment(token, c.id, next);
                        await loadDeltaComments();
                      } else {
                        await moderateComment(c.id, next);
                        await onRefresh();
                      }
                      onNotify(`Comment marked ${next}.`);
                    } catch (err) {
                      onNotify(err instanceof Error ? err.message : t('error.generic'));
                    }
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00] text-xs font-semibold"
                >
                  {c.status === 'visible' ? t('action.hide') : t('action.restore')}
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(c)}
                  className="p-1.5 rounded-lg border border-red-500/30 text-red-500 hover:bg-red-500/10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete comment?"
        message={t('admin.confirmDeleteBody')}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            if (deleteTarget.source === 'delta_cloud') {
              const token = await getAdminBearerToken();
              if (!token) throw new Error('Administrator authorization required.');
              await deleteDeltaCloudComment(token, deleteTarget.id);
              await loadDeltaComments();
            } else {
              await deleteComment(deleteTarget.id);
              await onRefresh();
            }
            setDeleteTarget(null);
            onNotify('Comment permanently deleted.');
          } catch (err) {
            setDeleteTarget(null);
            onNotify(err instanceof Error ? err.message : t('error.generic'));
          }
        }}
      />
    </div>
  );
};

// =============================================================================
// ADMIN ROLES & RBAC (SUPER ADMIN ONLY)
// =============================================================================
export const AdminRolesPanel: React.FC<{
  admins: AdminRecord[];
  users: UserProfile[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}> = ({ admins, users, onRefresh, onNotify }) => {
  const { t } = useI18n();
  const [manualUid, setManualUid] = useState('');
  const [manualEmail, setManualEmail] = useState('');
  const [manualName, setManualName] = useState('');
  const [manualRole, setManualRole] = useState<AdminRole>('content_admin');
  const [saving, setSaving] = useState(false);

  const adminMap = useMemo(() => new Map(admins.map((a) => [a.uid, a])), [admins]);

  const handleAssign = async (uid: string, email: string, displayName: string, role: AdminRole) => {
    setSaving(true);
    try {
      await assignAdminRole({ uid, email, displayName, role });
      await onRefresh();
      onNotify(`Assigned ${role.replace('_', ' ')} role to ${displayName || email}.`);
    } finally {
      setSaving(false);
    }
  };

  const handleRevoke = async (uid: string, label: string) => {
    setSaving(true);
    try {
      await removeAdminRole(uid);
      await onRefresh();
      onNotify(`Revoked admin role for ${label}.`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-2xl font-bold">{t('admin.admins')}</h2>
        <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3]">
          Role-Based Access Control enforced server-side by Firestore Security Rules.
        </p>
      </div>

      {/* Bootstrapped Super Admin */}
      <div className="rounded-xl border border-[#FF7A00]/40 bg-[#FF7A00]/8 p-4 flex items-start gap-3">
        <Shield className="w-5 h-5 text-[#FF7A00] shrink-0 mt-0.5" />
        <div className="text-xs space-y-1">
          <p className="font-semibold text-[#081F16] dark:text-white">Bootstrapped Platform Owner (Super Admin)</p>
          <p className="text-[#3A5448] dark:text-[#B3B3B3] font-mono">{BOOTSTRAP_ADMIN_EMAILS.join(', ')}</p>
          <p className="text-[#3A5448] dark:text-[#B3B3B3]">
            Verified by email claim in Firestore security rules. Cannot be accidentally locked out.
          </p>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        {/* Registered Users table with 1-click role selector */}
        <div className="lg:col-span-8 rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#DDE4E0] dark:border-[#2A2A2A] flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-[#FF7A00]" />
            <h3 className="font-display text-base font-bold">Registered Accounts ({users.length})</h3>
          </div>
          <div className="divide-y divide-[#DDE4E0] dark:divide-[#2A2A2A]/70">
            {users.map((u) => {
              const isBootstrap = BOOTSTRAP_ADMIN_EMAILS.some(
                (e) => e.toLowerCase() === (u.email || '').toLowerCase()
              );
              const existing = adminMap.get(u.uid);
              return (
                <div key={u.uid} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-sm truncate">{u.displayName || u.username}</p>
                    <p className="text-[11px] text-[#3A5448] dark:text-[#B3B3B3] truncate font-mono">
                      {u.email} · {u.uid.slice(0, 10)}…
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {isBootstrap ? (
                      <span className="px-2.5 py-1 rounded bg-[#FF7A00]/15 text-[#FF7A00] font-semibold">
                        Owner · Super Admin
                      </span>
                    ) : (
                      <>
                        <select
                          disabled={saving}
                          value={existing?.role || 'user'}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === 'user') {
                              if (existing) void handleRevoke(u.uid, u.email || u.displayName);
                            } else {
                              void handleAssign(u.uid, u.email, u.displayName, val as AdminRole);
                            }
                          }}
                          className="rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#0B0B0B] px-2.5 py-1.5 text-xs font-medium"
                        >
                          <option value="user">Standard User</option>
                          <option value="analytics_admin">{t('admin.roleAnalytics')}</option>
                          <option value="content_admin">{t('admin.roleContent')}</option>
                          <option value="super_admin">{t('admin.roleSuper')}</option>
                        </select>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Manual UID assignment */}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!manualUid.trim() || !manualEmail.trim()) return;
            await handleAssign(manualUid.trim(), manualEmail.trim(), manualName.trim() || manualEmail.trim(), manualRole);
            setManualUid('');
            setManualEmail('');
            setManualName('');
          }}
          className="lg:col-span-4 rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] p-5 space-y-3 self-start"
        >
          <h3 className="font-display text-base font-bold">Manual Role Assignment</h3>
          <p className="text-[11px] text-[#3A5448] dark:text-[#B3B3B3]">
            Pre-assign an admin role using a Firebase Auth UID.
          </p>
          <input required value={manualUid} onChange={(e) => setManualUid(e.target.value)} placeholder="Firebase UID *" className={inputCls} />
          <input required type="email" value={manualEmail} onChange={(e) => setManualEmail(e.target.value)} placeholder="Verified Email *" className={inputCls} />
          <input value={manualName} onChange={(e) => setManualName(e.target.value)} placeholder="Display Name" className={inputCls} />
          <select value={manualRole} onChange={(e) => setManualRole(e.target.value as AdminRole)} className={inputCls}>
            <option value="content_admin">{t('admin.roleContent')} — CMS & Moderation</option>
            <option value="analytics_admin">{t('admin.roleAnalytics')} — Read-only Analytics</option>
            <option value="super_admin">{t('admin.roleSuper')} — Full Access</option>
          </select>
          <button
            type="submit"
            disabled={saving}
            className="w-full py-2 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-xs font-semibold disabled:opacity-50"
          >
            Assign Role
          </button>
        </form>
      </div>
    </div>
  );
};

// =============================================================================
// VIP MEMBERSHIP PLANS & USER STATUS (SUPER ADMIN ONLY)
// =============================================================================
export const VipAdminPanel: React.FC<{
  plans: VipPlan[];
  users: UserProfile[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}> = ({ plans, users, onRefresh, onNotify }) => {
  const { t } = useI18n();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [cycle, setCycle] = useState<VipBillingCycle>('monthly');
  const [priceLabel, setPriceLabel] = useState('TBD via DTC');
  const [currency, setCurrency] = useState('DTC');
  const [featuresText, setFeaturesText] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const hasWeeklyPlan = plans.some((p) => p.billingCycle === 'weekly');

  const durationText = (c: VipBillingCycle) =>
    c === 'weekly' ? '7 days' : c === 'annual' ? '1 year' : '1 month';

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await saveVipPlan(
        {
          name,
          billingCycle: cycle,
          priceLabel: priceLabel.trim() || 'TBD via DTC',
          currency: currency.trim() || 'DTC',
          features: featuresText.split('\n').map((f) => f.trim()).filter(Boolean),
          isActive,
          sortOrder: cycle === 'weekly' ? 0 : cycle === 'monthly' ? 1 : 2,
        },
        editingId || undefined
      );
      setEditingId(null);
      setName('');
      setPriceLabel('TBD via DTC');
      setFeaturesText('');
      await onRefresh();
      onNotify('VIP plan definition saved.');
    } finally {
      setSaving(false);
    }
  };

  const handleInitWeeklyPlan = async () => {
    setSaving(true);
    try {
      const monthlyRef = plans.find((p) => p.billingCycle === 'monthly');
      const defaultFeatures = monthlyRef?.features?.length
        ? monthlyRef.features
        : [
            'Early access to dFlix+ VIP original premieres',
            'Ad-free adaptive HD & 4K streaming where supported',
            'VIP member badge on profile and comments',
            'Synced watchlist & resume across all devices',
          ];
      await saveVipPlan(
        {
          name: 'dFlix+ VIP Weekly',
          billingCycle: 'weekly',
          priceLabel: 'TBD via DTC',
          currency: monthlyRef?.currency || 'DTC',
          features: defaultFeatures,
          isActive: true,
          sortOrder: 0,
        },
        'vip_weekly'
      );
      setEditingId('vip_weekly');
      setName('dFlix+ VIP Weekly');
      setCycle('weekly');
      setPriceLabel('TBD via DTC');
      setCurrency(monthlyRef?.currency || 'DTC');
      setFeaturesText(defaultFeatures.join('\n'));
      setIsActive(true);
      await onRefresh();
      onNotify('Weekly VIP plan initialized. Set its configurable price and save.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-2xl font-bold">{t('admin.vip')}</h2>
        <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3]">
          Configure Weekly, Monthly, and Annual membership tier definitions and manually manage VIP access prior to DTC Payments launch.
        </p>
      </div>

      <div className="rounded-xl border border-[#FF7A00]/40 bg-[#FF7A00]/10 p-4 flex items-start gap-3 text-xs">
        <ShieldAlert className="w-5 h-5 text-[#FF7A00] shrink-0 mt-0.5" />
        <p className="text-[#081F16] dark:text-[#FFFFFF] leading-relaxed">{t('vip.integrationBanner')}</p>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <form
          onSubmit={(e) => void handleSavePlan(e)}
          className="lg:col-span-5 rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] p-5 space-y-3 self-start"
        >
          <div className="flex items-center gap-2">
            <Crown className="w-4 h-4 text-[#FF7A00]" />
            <h3 className="font-display text-base font-bold">{editingId ? 'Edit VIP Plan' : 'Add VIP Plan'}</h3>
          </div>
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Plan Name (e.g. dFlix+ VIP Weekly)" className={inputCls} />
          <div className="grid grid-cols-3 gap-2">
            <select value={cycle} onChange={(e) => setCycle(e.target.value as VipBillingCycle)} className={inputCls}>
              <option value="weekly">Weekly (7 days)</option>
              <option value="monthly">Monthly (1 month)</option>
              <option value="annual">Annual (1 year)</option>
            </select>
            <input value={priceLabel} onChange={(e) => setPriceLabel(e.target.value)} placeholder="Price (configurable)" className={inputCls} />
            <input value={currency} onChange={(e) => setCurrency(e.target.value)} placeholder="DTC" className={inputCls} />
          </div>
          <textarea
            rows={4}
            value={featuresText}
            onChange={(e) => setFeaturesText(e.target.value)}
            placeholder="One benefit per line..."
            className={inputCls}
          />
          <label className="inline-flex items-center gap-2 text-xs font-medium">
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="accent-[#FF7A00]" />
            Visible on VIP page
          </label>
          <div className="flex gap-2">
            <button type="submit" disabled={saving} className="flex-1 py-2 rounded-lg bg-[#FF7A00] text-white text-xs font-semibold hover:bg-[#E56D00]">
              {saving ? t('action.saving') : editingId ? 'Update Plan' : 'Create Plan'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setName('');
                  setPriceLabel('TBD via DTC');
                  setFeaturesText('');
                }}
                className="px-3 py-2 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] text-xs"
              >
                Cancel
              </button>
            )}
          </div>
        </form>

        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] divide-y divide-[#DDE4E0] dark:divide-[#2A2A2A]/70">
            <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <span className="font-display text-sm font-bold">Configured Plans ({plans.length})</span>
              {!hasWeeklyPlan && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleInitWeeklyPlan()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-xs font-semibold disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Weekly (7d) Plan
                </button>
              )}
            </div>
            {plans.length === 0 ? (
              <p className="p-6 text-center text-xs text-[#3A5448] dark:text-[#B3B3B3]">No VIP plans defined yet.</p>
            ) : (
              plans.map((p) => (
                <div key={p.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-semibold text-sm">{p.name}</p>
                    <p className="text-[#3A5448] dark:text-[#B3B3B3]">
                      {p.billingCycle} ({durationText(p.billingCycle)}) · {p.priceLabel} · {p.isActive ? 'Active' : 'Hidden'} · DTC ready
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(p.id);
                        setName(p.name);
                        setCycle(p.billingCycle);
                        setPriceLabel(p.priceLabel);
                        setCurrency(p.currency);
                        setFeaturesText(p.features.join('\n'));
                        setIsActive(p.isActive);
                      }}
                      className="p-1.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A]"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteVipPlan(p.id);
                        await onRefresh();
                        onNotify('VIP plan deleted.');
                      }}
                      className="p-1.5 rounded-lg border border-red-500/30 text-red-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] divide-y divide-[#DDE4E0] dark:divide-[#2A2A2A]/70">
            <div className="px-4 py-3 font-display text-sm font-bold">Member VIP Status Controls</div>
            {users.map((u) => {
              const isRenewable =
                u.vipStatus === 'weekly' || u.vipStatus === 'monthly' || u.vipStatus === 'annual';
              return (
                <div key={u.uid} className="p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold truncate">{u.displayName || u.email}</p>
                    <p className="text-[11px] text-[#3A5448] dark:text-[#B3B3B3] truncate">
                      {u.email}
                      {u.vipExpiresAt ? ` · Expires ${u.vipExpiresAt}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={u.vipStatus || 'none'}
                      onChange={async (e) => {
                        const next = e.target.value as VipStatus;
                        const expiry =
                          next === 'weekly' || next === 'monthly' || next === 'annual'
                            ? computeVipExpiryDate(next)
                            : '';
                        const matchedPlan = plans.find((p) => p.billingCycle === next);
                        await updateUserVipByAdmin(u.uid, next, expiry, matchedPlan?.id);
                        await onRefresh();
                        onNotify(`Updated VIP status for ${u.displayName || u.email}.`);
                      }}
                      className="rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#F4F6F5] dark:bg-[#0B0B0B] px-2.5 py-1.5 text-xs"
                    >
                      <option value="none">Standard</option>
                      <option value="weekly">VIP Weekly (7d)</option>
                      <option value="monthly">VIP Monthly (30d)</option>
                      <option value="annual">VIP Annual (365d)</option>
                      <option value="expired">Expired</option>
                    </select>
                    {isRenewable && (
                      <button
                        type="button"
                        onClick={async () => {
                          const cycleStatus = u.vipStatus as VipBillingCycle;
                          const nextExpiry = computeVipExpiryDate(cycleStatus, u.vipExpiresAt);
                          const matchedPlan = plans.find((p) => p.billingCycle === cycleStatus);
                          await updateUserVipByAdmin(u.uid, cycleStatus, nextExpiry, matchedPlan?.id);
                          await onRefresh();
                          onNotify(`Renewed ${cycleStatus} VIP for ${u.displayName || u.email} until ${nextExpiry}.`);
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-[#FF7A00]/50 text-[#FF7A00] hover:bg-[#FF7A00]/10 text-xs font-semibold"
                      >
                        Renew
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

// =============================================================================
// SYSTEM SETTINGS (SUPER ADMIN ONLY)
// =============================================================================
export const SystemSettingsPanel: React.FC<{
  config: SystemConfig | null;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}> = ({ config, onRefresh, onNotify }) => {
  const { t } = useI18n();
  const { getAdminBearerToken } = useAuth();
  const [siteName, setSiteName] = useState(config?.siteName || 'dFlix+');
  const [supportEmail, setSupportEmail] = useState(config?.supportEmail || 'support@dflixplus.com');
  const [saving, setSaving] = useState(false);

  // Minimal Delta Rewarded Ads display controls (DApp owner monetization only)
  const [adsEnabled, setAdsEnabled] = useState(true);
  const [adsShowOnHome, setAdsShowOnHome] = useState(true);
  const [adsAppId, setAdsAppId] = useState<number | null>(null);
  const [loadingAdsCfg, setLoadingAdsCfg] = useState(true);
  const [savingAdsCfg, setSavingAdsCfg] = useState(false);

  useEffect(() => {
    let active = true;
    fetchDeltaRewardedAdConfig()
      .then((cfg) => {
        if (!active) return;
        setAdsEnabled(cfg.enabled);
        setAdsShowOnHome(cfg.showOnHome);
        setAdsAppId(cfg.appId);
      })
      .finally(() => {
        if (active) setLoadingAdsCfg(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveSystemConfig({
        catalogInitialized: Boolean(config?.catalogInitialized),
        siteName: siteName.trim() || 'dFlix+',
        supportEmail: supportEmail.trim(),
        dtcPaymentsStatus: config?.dtcPaymentsStatus || 'awaiting_credentials',
        deltaAuthStatus: config?.deltaAuthStatus || 'firebase_active_delta_ready',
        aiTranslationStatus: config?.aiTranslationStatus || 'framework_ready',
      });
      await onRefresh();
      onNotify('System settings updated.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAdsConfig = async () => {
    setSavingAdsCfg(true);
    try {
      const token = await getAdminBearerToken();
      if (!token) {
        onNotify('Super Admin authorization token is unavailable. Please sign in again.');
        return;
      }
      const saved = await saveDeltaRewardedAdConfig(token, {
        enabled: adsEnabled,
        showOnHome: adsShowOnHome,
      });
      setAdsEnabled(saved.enabled);
      setAdsShowOnHome(saved.showOnHome);
      setAdsAppId(saved.appId);
      await onRefresh();
      onNotify('Delta Watch Ad display settings saved.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save Watch Ad settings.');
    } finally {
      setSavingAdsCfg(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h2 className="font-display text-2xl font-bold">{t('admin.settings')}</h2>
        <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3]">
          Platform metadata and integration readiness flags stored in <code className="font-mono">systemMeta/config</code>.
        </p>
      </div>

      <form
        onSubmit={(e) => void handleSave(e)}
        className="rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] p-6 space-y-4"
      >
        <div className="space-y-1">
          <label className="text-xs font-semibold">Platform Name</label>
          <input value={siteName} onChange={(e) => setSiteName(e.target.value)} className={inputCls} />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-semibold">Support Email</label>
          <input type="email" value={supportEmail} onChange={(e) => setSupportEmail(e.target.value)} className={inputCls} />
        </div>

        <div className="pt-2 border-t border-[#DDE4E0] dark:border-[#2A2A2A] space-y-2.5 text-xs">
          <p className="font-semibold uppercase tracking-wider text-[11px] text-[#3A5448] dark:text-[#B3B3B3]">
            External Integration Readiness
          </p>
          <div className="flex items-center justify-between py-2 border-b border-[#DDE4E0]/60 dark:border-[#2A2A2A]/50">
            <span>Authentication Provider</span>
            <span className="font-mono text-[#FF7A00]">Firebase Google Active · Delta Ready</span>
          </div>
          <div className="flex items-center justify-between py-2 border-b border-[#DDE4E0]/60 dark:border-[#2A2A2A]/50">
            <span>DTC Payments Gateway</span>
            <span className="font-mono text-[#3A5448] dark:text-[#B3B3B3]">Awaiting official credentials</span>
          </div>
          <div className="flex items-center justify-between py-2">
            <span>Content Translation Adapter</span>
            <span className="font-mono text-[#3A5448] dark:text-[#B3B3B3]">Pluggable interface ready (23 UI locales live)</span>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-xs font-semibold disabled:opacity-50"
        >
          {saving ? t('action.saving') : t('action.save')}
        </button>
      </form>

      {/* Minimal Delta Rewarded Ads Home Display Controls */}
      <div className="rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] p-6 space-y-4">
        <div className="space-y-1">
          <h3 className="font-display text-base font-bold text-[#081F16] dark:text-white">
            Delta Rewarded Ads (Watch Ad)
          </h3>
          <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3] leading-relaxed">
            Controls visibility of the voluntary Watch Ad card inside the Delta Mini App. Rewards accrue strictly to the dFlix+ DApp ({adsAppId ? `App ID ${adsAppId}` : 'App ID 65'}) via Delta&apos;s official USCT settlement page—never to individual user accounts.
          </p>
        </div>

        {loadingAdsCfg ? (
          <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3]">Loading Watch Ad settings...</p>
        ) : (
          <div className="space-y-3 text-xs">
            <label className="flex items-center justify-between gap-3 py-2 border-b border-[#DDE4E0]/60 dark:border-[#2A2A2A]/50 cursor-pointer">
              <span className="font-medium text-[#081F16] dark:text-white">
                Enable Watch Ad section
              </span>
              <input
                type="checkbox"
                checked={adsEnabled}
                onChange={(e) => setAdsEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#FF7A00]"
              />
            </label>
            <label className="flex items-center justify-between gap-3 py-2 cursor-pointer">
              <span className="font-medium text-[#081F16] dark:text-white">
                Show Watch Ad on Home page
              </span>
              <input
                type="checkbox"
                checked={adsShowOnHome}
                disabled={!adsEnabled}
                onChange={(e) => setAdsShowOnHome(e.target.checked)}
                className="h-4 w-4 accent-[#FF7A00] disabled:opacity-50"
              />
            </label>

            <button
              type="button"
              disabled={savingAdsCfg}
              onClick={() => void handleSaveAdsConfig()}
              className="px-5 py-2.5 rounded-lg bg-[#FF7A00] hover:bg-[#E56D00] text-white text-xs font-semibold disabled:opacity-50"
            >
              {savingAdsCfg ? t('action.saving') : 'Save Watch Ad Settings'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

// =============================================================================
// DELTA AUTHENTICATION RECORDS (SUPER ADMIN ONLY)
// =============================================================================
export const DeltaUsersAdminPanel: React.FC<{
  users: UserProfile[];
}> = ({ users }) => {
  const { getAdminBearerToken, isSuperAdmin } = useAuth();
  const { t, formatDate } = useI18n();
  const [records, setRecords] = useState<DeltaAuthRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadRecords = useCallback(async () => {
    if (!isSuperAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const token = await getAdminBearerToken();
      if (!token) {
        setError('Administrator authorization token is unavailable. Please sign in again.');
        setRecords([]);
        return;
      }
      const data = await fetchDeltaUsersForAdmin(token);
      setRecords(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Delta authentication records.');
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, [getAdminBearerToken, isSuperAdmin]);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  const formatIsoDateTime = (iso: string) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return `${formatDate(d)} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold">{t('admin.deltaUsers')}</h2>
          <p className="text-xs text-[#3A5448] dark:text-[#B3B3B3]">
            Verified Delta Mini App authentication records, deduplicated by DID. Raw authentication tokens are never stored or displayed.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadRecords()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DDE4E0] dark:border-[#2A2A2A] hover:border-[#FF7A00] text-xs font-semibold disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Delta Mini App Users */}
      <div className="rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#DDE4E0] dark:border-[#2A2A2A] flex items-center justify-between">
          <span className="font-display text-sm font-bold">
            Delta Mini App Users ({records.length})
          </span>
          <span className="text-[11px] font-mono text-[#FF7A00]">
            Source: Delta ICP Canisters
          </span>
        </div>

        {error && (
          <div className="m-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F4F6F5] dark:bg-[#111111] text-[#3A5448] dark:text-[#B3B3B3]">
              <tr>
                <th className="px-4 py-2.5 text-start font-semibold">Username</th>
                <th className="px-4 py-2.5 text-start font-semibold">UID</th>
                <th className="px-4 py-2.5 text-start font-semibold">Verified DID</th>
                <th className="px-4 py-2.5 text-start font-semibold">Country</th>
                <th className="px-4 py-2.5 text-start font-semibold">Auth Source</th>
                <th className="px-4 py-2.5 text-start font-semibold">Status</th>
                <th className="px-4 py-2.5 text-start font-semibold">First Auth</th>
                <th className="px-4 py-2.5 text-start font-semibold">Last Auth</th>
                <th className="px-4 py-2.5 text-end font-semibold">Count</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DDE4E0] dark:divide-[#2A2A2A]/70">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-[#3A5448] dark:text-[#B3B3B3]">
                    Loading Delta authentication records...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-[#3A5448] dark:text-[#B3B3B3]">
                    No verified Delta Mini App authentications recorded yet.
                  </td>
                </tr>
              ) : (
                records.map((rec) => (
                  <tr key={rec.did} className="hover:bg-[#F4F6F5]/60 dark:hover:bg-[#202020]/40">
                    <td className="px-4 py-3 font-semibold whitespace-nowrap">
                      {rec.username}
                      {rec.isSuperAdmin && (
                        <span className="ms-2 text-[10px] font-semibold uppercase tracking-wider text-[#FF7A00]">
                          Super Admin
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono whitespace-nowrap">{rec.uid || '—'}</td>
                    <td className="px-4 py-3 font-mono whitespace-nowrap">{rec.did}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{rec.cCode || '—'}</td>
                    <td className="px-4 py-3 whitespace-nowrap">Delta Mini App</td>
                    <td className="px-4 py-3 whitespace-nowrap text-green-600 dark:text-green-400 font-semibold">
                      Verified
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                      {formatIsoDateTime(rec.firstAuthenticatedAt)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                      {formatIsoDateTime(rec.lastAuthenticatedAt)}
                    </td>
                    <td className="px-4 py-3 text-end font-mono tabular-nums font-semibold">
                      {rec.authCount}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Ordinary Web App Users (Firebase / Google) */}
      <div className="rounded-xl border border-[#DDE4E0] dark:border-[#2A2A2A] bg-[#FFFFFF] dark:bg-[#181818] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#DDE4E0] dark:border-[#2A2A2A] flex items-center justify-between">
          <span className="font-display text-sm font-bold">
            Web App Users — Firebase / Google ({users.length})
          </span>
          <span className="text-[11px] font-mono text-[#3A5448] dark:text-[#B3B3B3]">
            Source: Web Browser
          </span>
        </div>
        <div className="divide-y divide-[#DDE4E0] dark:divide-[#2A2A2A]/70">
          {users.length === 0 ? (
            <p className="p-6 text-center text-xs text-[#3A5448] dark:text-[#B3B3B3]">
              No Web App user records loaded.
            </p>
          ) : (
            users.map((u) => (
              <div key={u.uid} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold truncate">{u.displayName || u.username || 'Member'}</p>
                  <p className="text-[11px] text-[#3A5448] dark:text-[#B3B3B3] truncate">{u.email}</p>
                </div>
                <span className="text-[11px] font-mono text-[#3A5448] dark:text-[#B3B3B3]">
                  {u.authProvider || 'google'}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
