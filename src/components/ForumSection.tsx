import React, { useMemo, useState } from 'react';
import {
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CornerDownRight,
  MessageSquare,
  Pin,
  PinOff,
  RefreshCw,
  Send,
  Shield,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  PREGUNTA4_FORUM_MAX_PTS,
  PREGUNTA4_FORUM_UNIT_PTS,
} from '../data/cybersecurityCourse';
import type {
  ForumPost,
  ForumPostEstado,
  ForumReactionKey,
  ForumReactionsMap,
} from '../types/moodle';

export interface ForumSubmitPayload {
  parentId?: string;
  titulo?: string;
  estado: ForumPostEstado;
  mensaje: string;
}

export interface ForumSubmitResult {
  ok: boolean;
  error?: string;
}

export interface ForumSectionProps {
  posts: ForumPost[];
  draft: string;
  notice?: string | null;
  errorNotice?: string | null;
  syncing?: boolean;
  isProfessor?: boolean;
  myForumCount: number;
  currentActorKey: string;
  unreadIds: Set<string>;
  onDraftChange: (v: string) => void;
  onRefresh: () => void;
  onMarkAllRead: () => void;
  onMarkPostsRead: (ids: string[]) => void;
  onSubmit: (payload: ForumSubmitPayload) => Promise<ForumSubmitResult>;
  onReact: (postId: string, reaction: ForumReactionKey) => void;
  onModerate?: (
    postId: string,
    patch: { fijado?: boolean; estado?: ForumPostEstado }
  ) => void;
  onDeletePost?: (postId: string) => void;
}

type ForumFilter = 'todos' | 'nuevos' | 'dudas' | 'sin_responder' | 'fijados';
type ForumSort = 'actividad' | 'recientes';

const COMPOSER_STATES: Array<{
  id: Exclude<ForumPostEstado, 'resuelta'>;
  emoji: string;
  label: string;
  shortDesc: string;
}> = [
  { id: 'debate', emoji: '💬', label: 'Debate', shortDesc: 'Aporte o postura argumentada' },
  { id: 'duda', emoji: '🤔', label: 'Tengo duda', shortDesc: 'Pregunta abierta al grupo o docente' },
  { id: 'suspenso', emoji: '⏳', label: 'En suspenso', shortDesc: 'Punto por confirmar o en espera' },
  { id: 'entendi', emoji: '💡', label: '¡Entendí!', shortDesc: 'Síntesis o hallazgo comprobado' },
];

const REACTION_BUTTONS: Array<{
  key: ForumReactionKey;
  emoji: string;
  label: string;
  activeClass: string;
}> = [
  {
    key: 'duda',
    emoji: '🤔',
    label: 'Duda',
    activeClass: 'border-amber-300 bg-amber-50 text-amber-900',
  },
  {
    key: 'suspenso',
    emoji: '⏳',
    label: 'Suspenso',
    activeClass: 'border-orange-300 bg-orange-50 text-orange-900',
  },
  {
    key: 'entendi',
    emoji: '💡',
    label: '¡Entendí!',
    activeClass: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  },
  {
    key: 'util',
    emoji: '👏',
    label: 'Útil',
    activeClass: 'border-blue-300 bg-blue-50 text-[#0F6CBF]',
  },
];

const STATE_LABELS: Record<ForumPostEstado, { emoji: string; label: string; toneClass: string }> = {
  debate: {
    emoji: '💬',
    label: 'Debate',
    toneClass: 'text-slate-600',
  },
  duda: {
    emoji: '🤔',
    label: 'Duda abierta',
    toneClass: 'text-amber-800',
  },
  suspenso: {
    emoji: '⏳',
    label: 'En suspenso',
    toneClass: 'text-orange-800',
  },
  entendi: {
    emoji: '💡',
    label: '¡Entendí!',
    toneClass: 'text-emerald-800',
  },
  resuelta: {
    emoji: '✅',
    label: 'Duda resuelta',
    toneClass: 'text-emerald-800',
  },
};

const FORUM_STOPWORDS = new Set([
  'para',
  'como',
  'porque',
  'sobre',
  'desde',
  'entre',
  'cuando',
  'donde',
  'este',
  'esta',
  'estos',
  'estas',
  'pero',
  'sino',
  'unos',
  'unas',
  'todo',
  'toda',
  'todos',
  'todas',
  'muy',
  'mas',
  'solo',
  'cada',
  'puede',
  'pueden',
  'hacer',
  'tener',
  'sobre',
  'curso',
  'equipo',
]);

function normalizeForumText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^@[^:\n]+:\s*/i, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeForumText(text: string): string[] {
  return normalizeForumText(text)
    .split(' ')
    .filter((t) => t.length >= 3 && !FORUM_STOPWORDS.has(t));
}

function validateClientForumOriginality(params: {
  mensaje: string;
  posts: ForumPost[];
  isProfessor?: boolean;
}): { ok: boolean; error?: string } {
  const cleanBody = params.mensaje.replace(/^@[^:\n]+:\s*/i, '').trim();
  if (cleanBody.length < 10) {
    return {
      ok: false,
      error: 'Tu mensaje es demasiado corto. Desarrolla tu idea con al menos 10 caracteres.',
    };
  }
  if (params.isProfessor) {
    return { ok: true };
  }

  const words = cleanBody.split(/\s+/).filter(Boolean);
  if (cleanBody.length < 25 || words.length < 6) {
    return {
      ok: false,
      error:
        'Para que tu aporte sea evaluable en el foro, redacta al menos 6 palabras (25 caracteres) con un argumento propio.',
    };
  }

  const candidateTokens = new Set(tokenizeForumText(cleanBody));
  if (candidateTokens.size < 4) {
    return {
      ok: false,
      error:
        'Evita frases repetitivas o rellenos. Incluye conceptos concretos del tema en tu propia redacción.',
    };
  }

  const normCandidate = normalizeForumText(cleanBody);
  for (const existing of params.posts) {
    const normExisting = normalizeForumText(existing.mensaje);
    if (!normExisting) continue;
    if (normCandidate === normExisting) {
      return {
        ok: false,
        error:
          'Este mensaje es idéntico a una publicación anterior del foro. Redacta tu propia postura o análisis.',
      };
    }

    const existingTokens = new Set(tokenizeForumText(existing.mensaje));
    if (existingTokens.size < 4) continue;

    let intersection = 0;
    candidateTokens.forEach((t) => {
      if (existingTokens.has(t)) intersection += 1;
    });
    const union = candidateTokens.size + existingTokens.size - intersection;
    const jaccard = union > 0 ? intersection / union : 0;
    const containment = intersection / Math.min(candidateTokens.size, existingTokens.size);

    if (jaccard >= 0.65 || (intersection >= 6 && containment >= 0.8)) {
      return {
        ok: false,
        error:
          'Tu mensaje repite casi textualmente otro aporte o la consigna del foro. Reformúlalo con tus propias palabras y ejemplos.',
      };
    }
  }

  return { ok: true };
}

function getReactionsCount(reacciones: ForumReactionsMap | undefined, key: ForumReactionKey): number {
  return Array.isArray(reacciones?.[key]) ? reacciones[key].length : 0;
}

function hasActorReacted(
  reacciones: ForumReactionsMap | undefined,
  key: ForumReactionKey,
  actorKey: string
): boolean {
  if (!actorKey || !Array.isArray(reacciones?.[key])) return false;
  return reacciones[key].includes(actorKey);
}

export const ForumSection: React.FC<ForumSectionProps> = ({
  posts,
  draft,
  notice,
  errorNotice,
  syncing,
  isProfessor,
  myForumCount,
  currentActorKey,
  unreadIds,
  onDraftChange,
  onRefresh,
  onMarkAllRead,
  onMarkPostsRead,
  onSubmit,
  onReact,
  onModerate,
  onDeletePost,
}) => {
  const [threadTitle, setThreadTitle] = useState('');
  const [composerEstado, setComposerEstado] =
    useState<Exclude<ForumPostEstado, 'resuelta'>>('debate');
  const [composerGuardMsg, setComposerGuardMsg] = useState<string | null>(null);
  const [submittingRoot, setSubmittingRoot] = useState(false);

  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyingTargetAuthor, setReplyingTargetAuthor] = useState<string>('');
  const [replyDraft, setReplyDraft] = useState('');
  const [replyEstado, setReplyEstado] =
    useState<Exclude<ForumPostEstado, 'resuelta'>>('debate');
  const [replyGuardMsg, setReplyGuardMsg] = useState<string | null>(null);
  const [submittingReply, setSubmittingReply] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [filter, setFilter] = useState<ForumFilter>('todos');
  const [sortBy, setSortBy] = useState<ForumSort>('actividad');
  const [expandedThreads, setExpandedThreads] = useState<Record<string, boolean>>({});

  const myForumPts = Math.min(
    PREGUNTA4_FORUM_MAX_PTS,
    Math.max(0, myForumCount) * PREGUNTA4_FORUM_UNIT_PTS
  );

  const { rootPosts, repliesByParent, stats } = useMemo(() => {
    const idSet = new Set(posts.map((p) => p.id));
    const roots = posts.filter((p) => !p.parentId || !idSet.has(p.parentId));
    const replyMap = new Map<string, ForumPost[]>();

    posts.forEach((p) => {
      if (p.parentId && idSet.has(p.parentId)) {
        const list = replyMap.get(p.parentId) || [];
        list.push(p);
        replyMap.set(p.parentId, list);
      }
    });

    let openDoubtsCount = 0;
    let unansweredCount = 0;
    let pinnedCount = 0;

    roots.forEach((root) => {
      const replies = replyMap.get(root.id) || [];
      const hasDoubt =
        root.estado === 'duda' ||
        root.estado === 'suspenso' ||
        (root.estado !== 'resuelta' &&
          replies.some((r) => r.estado === 'duda' || r.estado === 'suspenso'));
      if (hasDoubt && root.estado !== 'resuelta') {
        openDoubtsCount += 1;
      }
      if (replies.length === 0) {
        unansweredCount += 1;
      }
      if (root.fijado) {
        pinnedCount += 1;
      }
    });

    const unreadCount = posts.filter((p) => unreadIds.has(p.id)).length;

    return {
      rootPosts: roots,
      repliesByParent: replyMap,
      stats: {
        rootCount: roots.length,
        totalMessages: posts.length,
        unreadCount,
        openDoubtsCount,
        unansweredCount,
        pinnedCount,
      },
    };
  }, [posts, unreadIds]);

  const filteredAndSortedRoots = useMemo(() => {
    const withMeta = rootPosts.map((root, idx) => {
      const replies = repliesByParent.get(root.id) || [];
      const threadIds = [root.id, ...replies.map((r) => r.id)];
      const hasUnread = threadIds.some((id) => unreadIds.has(id));
      const hasOpenDoubt =
        root.estado !== 'resuelta' &&
        (root.estado === 'duda' ||
          root.estado === 'suspenso' ||
          replies.some((r) => r.estado === 'duda' || r.estado === 'suspenso'));
      const latestReply = replies[replies.length - 1];
      const lastActivityMs = Math.max(
        root.createdAtMs ?? idx,
        ...replies.map((r, rIdx) => r.createdAtMs ?? idx + rIdx + 1)
      );
      const createdMs = root.createdAtMs ?? idx;

      return {
        root,
        replies,
        threadIds,
        hasUnread,
        hasOpenDoubt,
        latestReply,
        lastActivityMs,
        createdMs,
      };
    });

    const filtered = withMeta.filter((item) => {
      if (filter === 'nuevos') return item.hasUnread;
      if (filter === 'dudas') return item.hasOpenDoubt;
      if (filter === 'sin_responder') return item.replies.length === 0;
      if (filter === 'fijados') return Boolean(item.root.fijado);
      return true;
    });

    filtered.sort((a, b) => {
      if (Boolean(a.root.fijado) !== Boolean(b.root.fijado)) {
        return a.root.fijado ? -1 : 1;
      }
      if (sortBy === 'recientes') {
        return b.createdMs - a.createdMs;
      }
      return b.lastActivityMs - a.lastActivityMs;
    });

    return filtered;
  }, [rootPosts, repliesByParent, unreadIds, filter, sortBy]);

  const handleOpenThreadReply = (targetRootId: string, authorName: string) => {
    const shortAuthor = authorName.split('(')[0].trim();
    setReplyingToId(targetRootId);
    setReplyingTargetAuthor(shortAuthor);
    setReplyDraft(`@${shortAuthor}: `);
    setReplyEstado('debate');
    setReplyGuardMsg(null);
  };

  const handleRootSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setComposerGuardMsg(null);
    const trimmedMsg = draft.trim();
    const trimmedTitle = threadTitle.trim();

    if (!trimmedTitle && !isProfessor) {
      setComposerGuardMsg('Asigna un título breve al hilo para que el grupo ubique el tema.');
      return;
    }

    const check = validateClientForumOriginality({
      mensaje: trimmedMsg,
      posts,
      isProfessor,
    });
    if (!check.ok) {
      setComposerGuardMsg(check.error || 'Revisa la originalidad de tu comentario.');
      return;
    }

    setSubmittingRoot(true);
    try {
      const res = await onSubmit({
        titulo: trimmedTitle || undefined,
        estado: composerEstado,
        mensaje: trimmedMsg,
      });
      if (!res.ok) {
        setComposerGuardMsg(res.error || 'No se pudo publicar tu hilo.');
        return;
      }
      setThreadTitle('');
      setComposerEstado('debate');
    } finally {
      setSubmittingRoot(false);
    }
  };

  const handleReplySubmit = async (e: React.FormEvent, rootId: string) => {
    e.preventDefault();
    setReplyGuardMsg(null);
    const trimmed = replyDraft.trim();

    const check = validateClientForumOriginality({
      mensaje: trimmed,
      posts,
      isProfessor,
    });
    if (!check.ok) {
      setReplyGuardMsg(check.error || 'Revisa la originalidad de tu respuesta.');
      return;
    }

    setSubmittingReply(true);
    try {
      const res = await onSubmit({
        parentId: rootId,
        estado: replyEstado,
        mensaje: trimmed,
      });
      if (!res.ok) {
        setReplyGuardMsg(res.error || 'No se pudo publicar tu respuesta.');
        return;
      }
      setReplyDraft('');
      setReplyingToId(null);
      setReplyingTargetAuthor('');
      setReplyEstado('debate');
      setExpandedThreads((prev) => ({ ...prev, [rootId]: true }));
    } finally {
      setSubmittingReply(false);
    }
  };

  const renderReactionBar = (post: ForumPost) => {
    return (
      <div className="mt-3 flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
        {REACTION_BUTTONS.map((btn) => {
          const count = getReactionsCount(post.reacciones, btn.key);
          const active = hasActorReacted(post.reacciones, btn.key, currentActorKey);
          return (
            <button
              key={btn.key}
              type="button"
              onClick={() => onReact(post.id, btn.key)}
              aria-pressed={active}
              className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition ${
                active
                  ? btn.activeClass
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <span aria-hidden="true">{btn.emoji}</span>
              <span>{btn.label}</span>
              {count > 0 && (
                <span className="font-mono text-[11px] font-semibold tabular-nums">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Activity Banner & Live Read Status */}
      <div className="flex flex-col gap-3 rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-[#0F6CBF] sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-slate-800">
            <strong className="text-[#0F6CBF]">Debate académico por hilos (12mo 1 – 12mo 4):</strong>{' '}
            <span className="font-mono tabular-nums">{stats.rootCount}</span> hilos ·{' '}
            <span className="font-mono tabular-nums">{stats.totalMessages}</span> mensajes ·{' '}
            <span
              className={`font-semibold tabular-nums ${
                stats.unreadCount > 0 ? 'text-[#0F6CBF]' : 'text-slate-600'
              }`}
            >
              {stats.unreadCount} sin leer
            </span>{' '}
            ·{' '}
            <span
              className={`font-semibold tabular-nums ${
                stats.openDoubtsCount > 0 ? 'text-amber-800' : 'text-slate-600'
              }`}
            >
              {stats.openDoubtsCount} dudas abiertas
            </span>
          </p>
          {!isProfessor && (
            <p className="font-semibold text-slate-800">
              Puntos de tu equipo en Pregunta 4 (Foro):{' '}
              <span className="font-mono text-[#0F6CBF] tabular-nums">
                {myForumPts} / {PREGUNTA4_FORUM_MAX_PTS} pts
              </span>{' '}
              <span className="font-normal text-slate-600">
                ({myForumCount} aporte(s) originales · 2 pts por aporte · máx. 2 aportes = 4 pts)
              </span>
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-center">
          {stats.unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="inline-flex min-h-[36px] shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F6CBF] hover:bg-blue-50"
            >
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Marcar leído</span>
            </button>
          )}
          <button
            type="button"
            onClick={onRefresh}
            disabled={syncing}
            className="inline-flex min-h-[36px] shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F6CBF] hover:bg-blue-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>Actualizar debate</span>
          </button>
        </div>
      </div>

      {/* New Thread Composer (placed upfront so students can create structured threads cleanly) */}
      <form
        onSubmit={(e) => void handleRootSubmit(e)}
        className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900">
              Abrir nuevo hilo de debate
            </h3>
            <p className="text-xs text-slate-500">
              Redacta ideas propias con título descriptivo e intención pedagógica.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-800">
            <Shield className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
            <span>Moderación anti copia y pega activa</span>
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-7">
            <label
              htmlFor="forum-thread-title"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              Título del hilo {isProfessor ? '(opcional)' : '(obligatorio)'}
            </label>
            <input
              id="forum-thread-title"
              type="text"
              maxLength={120}
              value={threadTitle}
              onPaste={(e) => {
                if (!isProfessor) {
                  e.preventDefault();
                  setComposerGuardMsg(
                    'Pegado bloqueado en el título: escribe un enunciado breve con tus propias palabras.'
                  );
                }
              }}
              onChange={(e) => {
                setComposerGuardMsg(null);
                setThreadTitle(e.target.value);
              }}
              placeholder="Ej.: Cómo distinguir un correo institucional legítimo de un enlace suplantado"
              className="w-full min-h-[40px] rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#0F6CBF] focus:outline-hidden"
            />
          </div>

          <div className="sm:col-span-5">
            <span className="mb-1 block text-xs font-semibold text-slate-700">
              Intención o estado del aporte
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {COMPOSER_STATES.map((st) => {
                const selected = composerEstado === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    title={st.shortDesc}
                    onClick={() => setComposerEstado(st.id)}
                    className={`inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold whitespace-nowrap transition ${
                      selected
                        ? 'border-[#0F6CBF] bg-blue-50 text-[#0F6CBF]'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span aria-hidden="true">{st.emoji}</span>
                    <span>{st.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <label htmlFor="forum-reply" className="block text-xs font-semibold text-slate-700">
              Desarrollo de tu intervención (mín. 6 palabras originales)
            </label>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {draft.length}/1000
            </span>
          </div>
          <textarea
            id="forum-reply"
            rows={3}
            maxLength={1000}
            value={draft}
            onPaste={(e) => {
              if (!isProfessor) {
                e.preventDefault();
                setComposerGuardMsg(
                  'Pegado bloqueado: el foro evalúa comprensión genuina. Redacta tu aporte directamente desde el teclado.'
                );
              }
            }}
            onDrop={(e) => {
              if (!isProfessor) {
                e.preventDefault();
                setComposerGuardMsg(
                  'Arrastrar texto está deshabilitado en el foro académico.'
                );
              }
            }}
            onChange={(e) => {
              const nextVal = e.target.value;
              if (!isProfessor && nextVal.length - draft.length > 40) {
                setComposerGuardMsg(
                  'Se detectó inserción masiva de texto. Redacta tu respuesta paso a paso con tus propias palabras.'
                );
                return;
              }
              setComposerGuardMsg(null);
              onDraftChange(nextVal);
            }}
            placeholder="Expón un ejemplo concreto, duda razonada o reflexión argumentada sobre el tema..."
            className="w-full rounded-lg border border-slate-300 p-3 text-sm text-slate-900 focus:border-[#0F6CBF] focus:outline-hidden"
          />
        </div>

        {(composerGuardMsg || errorNotice) && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
            {composerGuardMsg || errorNotice}
          </p>
        )}
        {notice && !composerGuardMsg && !errorNotice && (
          <p className="text-xs font-medium text-emerald-700">{notice}</p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-slate-500">
            {stats.totalMessages} mensajes totales en el curso · Respuestas anidadas por hilo
          </p>
          <button
            type="submit"
            disabled={submittingRoot || !draft.trim()}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#0F6CBF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B5699] disabled:opacity-50"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>{submittingRoot ? 'Publicando...' : 'Publicar hilo en el foro'}</span>
          </button>
        </div>
      </form>

      {/* Filter & Sort Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filtrar hilos del foro">
          {(
            [
              { id: 'todos', label: `Todos (${stats.rootCount})` },
              { id: 'nuevos', label: `Nuevos (${stats.unreadCount})` },
              { id: 'dudas', label: `Dudas (${stats.openDoubtsCount})` },
              { id: 'sin_responder', label: `Sin responder (${stats.unansweredCount})` },
              { id: 'fijados', label: `Fijados (${stats.pinnedCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              onClick={() => setFilter(tab.id)}
              className={`min-h-[34px] rounded-lg border px-3 py-1 text-xs font-semibold whitespace-nowrap transition ${
                filter === tab.id
                  ? 'border-[#0F6CBF] bg-[#0F6CBF] text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="inline-flex items-center gap-2 text-xs text-slate-600 self-start sm:self-center">
          <span>Ordenar:</span>
          <button
            type="button"
            onClick={() => setSortBy('actividad')}
            className={`min-h-[32px] rounded-lg border px-2.5 py-1 text-xs font-semibold ${
              sortBy === 'actividad'
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            Actividad reciente
          </button>
          <button
            type="button"
            onClick={() => setSortBy('recientes')}
            className={`min-h-[32px] rounded-lg border px-2.5 py-1 text-xs font-semibold ${
              sortBy === 'recientes'
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            Más recientes
          </button>
        </div>
      </div>

      {/* Threaded Posts List */}
      {filteredAndSortedRoots.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
          <MessageSquare className="mx-auto h-7 w-7 text-slate-300" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-slate-800">
            No hay hilos que coincidan con este filtro
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Cambia de pestaña o abre un nuevo hilo con el formulario superior.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredAndSortedRoots.map(({ root, replies, threadIds, hasUnread, latestReply }) => {
            const isInitialPrompt = root.id === 'foro-1';
            const rootStateMeta = STATE_LABELS[root.estado || 'debate'];
            const unreadReplyCount = replies.filter((r) => unreadIds.has(r.id)).length;
            const isExpanded = Boolean(expandedThreads[root.id]);
            const visibleReplies =
              replies.length > 2 && !isExpanded ? replies.slice(replies.length - 2) : replies;
            const hiddenRepliesCount = replies.length - visibleReplies.length;

            return (
              <div
                key={root.id}
                onMouseEnter={() => {
                  if (hasUnread) {
                    onMarkPostsRead(threadIds);
                  }
                }}
                className="space-y-2.5"
              >
                <article
                  className={`rounded-xl border bg-white p-4 sm:p-5 ${
                    root.fijado
                      ? 'border-blue-300'
                      : hasUnread
                      ? 'border-[#0F6CBF]/60'
                      : 'border-slate-200'
                  }`}
                >
                  {/* Zero-pill thread metadata line */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      {root.fijado && (
                        <span className="inline-flex items-center gap-1 font-bold text-[#0F6CBF]">
                          <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Hilo fijado</span>
                          <span aria-hidden="true" className="text-slate-300">·</span>
                        </span>
                      )}
                      {hasUnread && (
                        <span className="inline-flex items-center gap-1 font-bold text-[#0F6CBF]">
                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {unreadReplyCount > 0
                              ? `${unreadReplyCount} respuesta${unreadReplyCount > 1 ? 's' : ''} nueva${unreadReplyCount > 1 ? 's' : ''}`
                              : 'Nuevo'}
                          </span>
                          <span aria-hidden="true" className="text-slate-300">·</span>
                        </span>
                      )}
                      <span className={`font-semibold ${rootStateMeta.toneClass}`}>
                        <span aria-hidden="true">{rootStateMeta.emoji}</span> {rootStateMeta.label}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="font-bold text-slate-900">
                        {root.autor}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span>{root.rol === 'profesor' ? 'Docente Titular' : 'Estudiante'}</span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span>{root.fecha}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleOpenThreadReply(root.id, root.autor)}
                        className="font-semibold text-[#0F6CBF] hover:underline whitespace-nowrap shrink-0"
                      >
                        Responder en hilo
                      </button>

                      {isProfessor && onModerate && root.id.startsWith('remote-') && (
                        <>
                          <button
                            type="button"
                            onClick={() => onModerate(root.id, { fijado: !root.fijado })}
                            className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-[#0F6CBF] whitespace-nowrap shrink-0"
                          >
                            {root.fijado ? (
                              <>
                                <PinOff className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Desfijar</span>
                              </>
                            ) : (
                              <>
                                <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Fijar</span>
                              </>
                            )}
                          </button>

                          {(root.estado === 'duda' ||
                            root.estado === 'suspenso' ||
                            root.estado === 'resuelta') && (
                            <button
                              type="button"
                              onClick={() =>
                                onModerate(root.id, {
                                  estado: root.estado === 'resuelta' ? 'duda' : 'resuelta',
                                })
                              }
                              className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline whitespace-nowrap shrink-0"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>
                                {root.estado === 'resuelta' ? 'Reabrir duda' : 'Marcar resuelta'}
                              </span>
                            </button>
                          )}
                        </>
                      )}

                      {isProfessor &&
                        onDeletePost &&
                        !isInitialPrompt &&
                        (confirmDeleteId === root.id ? (
                          <span className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onDeletePost(root.id);
                                setConfirmDeleteId(null);
                              }}
                              className="rounded bg-red-600 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-red-700"
                            >
                              Eliminar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600"
                            >
                              No
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(root.id)}
                            className="inline-flex items-center gap-1 text-red-600 hover:underline font-medium whitespace-nowrap shrink-0"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Moderar</span>
                          </button>
                        ))}
                    </div>
                  </div>

                  {root.titulo && (
                    <h4 className="mt-2 font-display text-base font-bold text-slate-900">
                      {root.titulo}
                    </h4>
                  )}

                  <p className="mt-2 text-sm leading-relaxed text-slate-700">{root.mensaje}</p>

                  {/* Active Replies & Thread Status Summary */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-medium tabular-nums">
                      {replies.length === 0
                        ? 'Sin respuestas aún — sé el primero en aportar'
                        : `${replies.length} respuesta${replies.length > 1 ? 's' : ''} en este hilo${
                            latestReply
                              ? ` · Última de ${latestReply.autor.split('(')[0].trim()} (${latestReply.fecha})`
                              : ''
                          }`}
                    </span>
                    {replies.length > 2 && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedThreads((prev) => ({
                            ...prev,
                            [root.id]: !isExpanded,
                          }))
                        }
                        className="inline-flex items-center gap-1 font-semibold text-[#0F6CBF] hover:underline"
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Contraer historial</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Ver {hiddenRepliesCount} respuesta(s) anteriores</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  {renderReactionBar(root)}
                </article>

                {/* Nested replies under this debate thread (clean indent without thick left border) */}
                {visibleReplies.length > 0 && (
                  <div className="ml-4 sm:ml-8 space-y-2">
                    {visibleReplies.map((reply) => {
                      const replyStateMeta = STATE_LABELS[reply.estado || 'debate'];
                      const replyUnread = unreadIds.has(reply.id);
                      const isInitialReply = reply.id === 'foro-2';
                      return (
                        <article
                          key={reply.id}
                          className={`rounded-xl border p-3.5 sm:p-4 ${
                            replyUnread
                              ? 'border-[#0F6CBF]/50 bg-blue-50/30'
                              : 'border-slate-200 bg-slate-50/80'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <CornerDownRight
                                className="h-3.5 w-3.5 text-[#0F6CBF] shrink-0"
                                aria-hidden="true"
                              />
                              {replyUnread && (
                                <>
                                  <span className="font-bold text-[#0F6CBF]">Nuevo</span>
                                  <span aria-hidden="true" className="text-slate-300">·</span>
                                </>
                              )}
                              <span className={`font-semibold ${replyStateMeta.toneClass}`}>
                                <span aria-hidden="true">{replyStateMeta.emoji}</span>{' '}
                                {replyStateMeta.label}
                              </span>
                              <span aria-hidden="true" className="text-slate-300">·</span>
                              <span className="font-bold text-slate-900">{reply.autor}</span>
                              <span aria-hidden="true" className="text-slate-300">·</span>
                              <span>
                                {reply.rol === 'profesor' ? 'Docente Titular' : 'Estudiante'}
                              </span>
                              <span aria-hidden="true" className="text-slate-300">·</span>
                              <span>{reply.fecha}</span>
                            </div>

                            <div className="flex flex-wrap items-center gap-3">
                              <button
                                type="button"
                                onClick={() => handleOpenThreadReply(root.id, reply.autor)}
                                className="font-semibold text-[#0F6CBF] hover:underline"
                              >
                                Responder
                              </button>
                              {isProfessor &&
                                onDeletePost &&
                                !isInitialReply &&
                                (confirmDeleteId === reply.id ? (
                                  <span className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onDeletePost(reply.id);
                                        setConfirmDeleteId(null);
                                      }}
                                      className="rounded bg-red-600 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-red-700"
                                    >
                                      Eliminar
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600"
                                    >
                                      No
                                    </button>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(reply.id)}
                                    className="inline-flex items-center gap-1 text-red-600 hover:underline font-medium"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Moderar</span>
                                  </button>
                                ))}
                            </div>
                          </div>

                          <p className="mt-2 text-sm leading-relaxed text-slate-700">
                            {reply.mensaje}
                          </p>

                          {renderReactionBar(reply)}
                        </article>
                      );
                    })}
                  </div>
                )}

                {/* Inline threaded reply form with anti-copy & emotional state */}
                {replyingToId === root.id && (
                  <form
                    onSubmit={(e) => void handleReplySubmit(e, root.id)}
                    className="ml-4 sm:ml-8 rounded-xl border border-[#0F6CBF]/40 bg-white p-3.5 sm:p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#0F6CBF]">
                        Respondiendo a {replyingTargetAuthor || 'este hilo'} ({replyDraft.length}/1000)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setReplyingToId(null);
                          setReplyingTargetAuthor('');
                          setReplyDraft('');
                          setReplyGuardMsg(null);
                        }}
                        className="text-slate-500 hover:text-slate-800 font-medium"
                      >
                        Cancelar
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {COMPOSER_STATES.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setReplyEstado(st.id)}
                          className={`inline-flex min-h-[30px] items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                            replyEstado === st.id
                              ? 'border-[#0F6CBF] bg-blue-50 text-[#0F6CBF]'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <span aria-hidden="true">{st.emoji}</span>
                          <span>{st.label}</span>
                        </button>
                      ))}
                    </div>

                    <textarea
                      rows={2}
                      maxLength={1000}
                      autoFocus
                      value={replyDraft}
                      onPaste={(e) => {
                        if (!isProfessor) {
                          e.preventDefault();
                          setReplyGuardMsg(
                            'Pegado bloqueado: escribe tu respuesta con tus propias palabras.'
                          );
                        }
                      }}
                      onDrop={(e) => {
                        if (!isProfessor) {
                          e.preventDefault();
                          setReplyGuardMsg('Arrastrar texto está deshabilitado.');
                        }
                      }}
                      onChange={(e) => {
                        const nextVal = e.target.value;
                        if (!isProfessor && nextVal.length - replyDraft.length > 40) {
                          setReplyGuardMsg(
                            'Se detectó inserción masiva o pegado externo. Escribe directamente con el teclado.'
                          );
                          return;
                        }
                        setReplyGuardMsg(null);
                        setReplyDraft(nextVal);
                      }}
                      placeholder="Aporta una respuesta argumentada, aclaración o contraejemplo dentro del hilo..."
                      className="w-full rounded-lg border border-slate-300 p-2.5 text-sm text-slate-900 focus:border-[#0F6CBF] focus:outline-hidden"
                    />

                    {replyGuardMsg && (
                      <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                        {replyGuardMsg}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] text-amber-800">
                        <Shield className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                        <span>Redacción directa verificada</span>
                      </span>
                      <button
                        type="submit"
                        disabled={submittingReply || !replyDraft.trim()}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0F6CBF] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0B5699] disabled:opacity-50"
                      >
                        <Send className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{submittingReply ? 'Enviando...' : 'Enviar respuesta'}</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
