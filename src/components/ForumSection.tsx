import React, { useMemo, useRef, useState } from 'react';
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
  Reply,
  Send,
  Shield,
  Smile,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  FORUM_LMS_CRITERIA,
  PREGUNTA4_FORUM_MAX_PTS,
  PREGUNTA4_FORUM_UNIT_PTS,
} from '../data/cybersecurityCourse';
import type {
  ForumEvaluationResult,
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
  forumEvaluation?: ForumEvaluationResult;
  currentActorKey: string;
  isOwnPost?: (post: ForumPost) => boolean;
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
  { id: 'duda', emoji: '🤔', label: 'Duda', shortDesc: 'Pregunta abierta al grupo o docente' },
  { id: 'suspenso', emoji: '⏳', label: 'Suspenso', shortDesc: 'Punto por confirmar o en espera' },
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
    activeClass: 'border-teal-300 bg-teal-50 text-teal-900',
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

const QUICK_CHAT_EMOJIS = [
  '🤔',
  '⏳',
  '💡',
  '👏',
  '✅',
  '👍',
  '🙌',
  '😊',
  '🔐',
  '🛡️',
  '⚠️',
  '❓',
  '💻',
  '📌',
  '📝',
  '🚀',
];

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
  if (cleanBody.length < 2) {
    return {
      ok: false,
      error: 'Escribe tu mensaje antes de enviarlo al foro.',
    };
  }
  if (params.isProfessor) {
    return { ok: true };
  }

  const normCandidate = normalizeForumText(cleanBody);
  const candidateTokens = new Set(tokenizeForumText(cleanBody));

  for (const existing of params.posts) {
    const normExisting = normalizeForumText(existing.mensaje);
    if (!normExisting) continue;
    if (normCandidate.length >= 25 && normCandidate === normExisting) {
      return {
        ok: false,
        error:
          'Este mensaje es idéntico a una publicación anterior del foro. Redacta tu propia postura o análisis.',
      };
    }

    if (candidateTokens.size < 6) continue;
    const existingTokens = new Set(tokenizeForumText(existing.mensaje));
    if (existingTokens.size < 6) continue;

    let intersection = 0;
    candidateTokens.forEach((t) => {
      if (existingTokens.has(t)) intersection += 1;
    });
    const union = candidateTokens.size + existingTokens.size - intersection;
    const jaccard = union > 0 ? intersection / union : 0;

    if (jaccard >= 0.85 && intersection >= 6) {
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

function getAuthorInitials(autor: string, rol: ForumPost['rol']): string {
  if (rol === 'profesor') return 'PR';
  const clean = autor.replace(/\(.*?\)/g, '').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0] || ''}${words[1][0] || ''}`.toUpperCase();
  }
  return (clean.slice(0, 2) || 'EQ').toUpperCase();
}

function compactStr(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, '');
}

export const ForumSection: React.FC<ForumSectionProps> = ({
  posts,
  draft,
  notice,
  errorNotice,
  syncing,
  isProfessor,
  myForumCount,
  forumEvaluation,
  currentActorKey,
  isOwnPost,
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
  const [submittingMessage, setSubmittingMessage] = useState(false);

  const [replyingTo, setReplyingTo] = useState<{
    rootId: string;
    threadTitle: string;
    targetAuthor: string;
    targetSnippet: string;
  } | null>(null);
  const [replyDraft, setReplyDraft] = useState('');

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [filter, setFilter] = useState<ForumFilter>('todos');
  const [sortBy, setSortBy] = useState<ForumSort>('actividad');
  const [expandedThreads, setExpandedThreads] = useState<Record<string, boolean>>({});
  const [showCriteriaDetails, setShowCriteriaDetails] = useState(false);
  const [showEmojiTray, setShowEmojiTray] = useState(false);

  const composerTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const myForumPts =
    forumEvaluation?.puntosBase4 ??
    Math.min(
      PREGUNTA4_FORUM_MAX_PTS,
      Math.max(0, myForumCount) * PREGUNTA4_FORUM_UNIT_PTS
    );

  const checkOwnMessage = (post: ForumPost): boolean => {
    if (isOwnPost) return isOwnPost(post);
    if (isProfessor) return post.rol === 'profesor';
    if (post.rol === 'profesor') return false;
    const normActor = compactStr(currentActorKey);
    const normAutor = compactStr(post.autor);
    return Boolean(normActor && normAutor && normAutor.includes(normActor));
  };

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

  const activeMessageValue = replyingTo ? replyDraft : draft;

  const setActiveMessageValue = (val: string) => {
    if (replyingTo) {
      setReplyDraft(val);
    } else {
      onDraftChange(val);
    }
  };

  const handleOpenThreadReply = (targetRoot: ForumPost, quotedPost: ForumPost) => {
    const shortAuthor = quotedPost.autor.split('(')[0].trim();
    const snippet = quotedPost.mensaje
      .replace(/^@[^:\n]+:\s*/i, '')
      .trim()
      .slice(0, 96);

    setReplyingTo({
      rootId: targetRoot.id,
      threadTitle: targetRoot.titulo || `Hilo de ${targetRoot.autor.split('(')[0].trim()}`,
      targetAuthor: shortAuthor,
      targetSnippet: snippet,
    });
    setReplyDraft(`@${shortAuthor}: `);
    setComposerGuardMsg(null);
    window.setTimeout(() => {
      composerTextareaRef.current?.focus();
    }, 60);
  };

  const handleInsertEmojiAtCursor = (emoji: string) => {
    const el = composerTextareaRef.current;
    const current = activeMessageValue;
    if (!el) {
      setActiveMessageValue(`${current}${emoji}`);
      return;
    }
    const start = typeof el.selectionStart === 'number' ? el.selectionStart : current.length;
    const end = typeof el.selectionEnd === 'number' ? el.selectionEnd : current.length;
    const nextVal = `${current.slice(0, start)}${emoji}${current.slice(end)}`.slice(0, 1000);
    setComposerGuardMsg(null);
    setActiveMessageValue(nextVal);
    window.requestAnimationFrame(() => {
      const target = composerTextareaRef.current;
      if (!target) return;
      const nextPos = Math.min(nextVal.length, start + emoji.length);
      target.focus();
      try {
        target.setSelectionRange(nextPos, nextPos);
      } catch {
        // Ignore selection errors on unsupported mobile inputs
      }
    });
  };

  const handleCancelReply = () => {
    setReplyingTo(null);
    setReplyDraft('');
    setComposerGuardMsg(null);
  };

  const handleComposerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setComposerGuardMsg(null);

    if (replyingTo) {
      const trimmed = replyDraft.trim();
      const check = validateClientForumOriginality({
        mensaje: trimmed,
        posts,
        isProfessor,
      });
      if (!check.ok) {
        setComposerGuardMsg(check.error || 'Revisa la originalidad de tu respuesta.');
        return;
      }

      setSubmittingMessage(true);
      try {
        const res = await onSubmit({
          parentId: replyingTo.rootId,
          estado: composerEstado,
          mensaje: trimmed,
        });
        if (!res.ok) {
          setComposerGuardMsg(res.error || 'No se pudo publicar tu respuesta.');
          return;
        }
        setExpandedThreads((prev) => ({ ...prev, [replyingTo.rootId]: true }));
        setReplyDraft('');
        setReplyingTo(null);
        setComposerEstado('debate');
        setShowEmojiTray(false);
      } finally {
        setSubmittingMessage(false);
      }
      return;
    }

    const trimmedMsg = draft.trim();
    const trimmedTitle = threadTitle.trim();

    if (!trimmedTitle && !isProfessor) {
      setComposerGuardMsg('Escribe un título breve para abrir el nuevo hilo del chat.');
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

    setSubmittingMessage(true);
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
      setShowEmojiTray(false);
    } finally {
      setSubmittingMessage(false);
    }
  };

  const renderReactionsAndActions = (
    post: ForumPost,
    rootThread: ForumPost,
    isOwn: boolean,
    isInitialProtected: boolean
  ) => {
    return (
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/10">
        <div className="flex flex-wrap items-center gap-1">
          {REACTION_BUTTONS.map((btn) => {
            const count = getReactionsCount(post.reacciones, btn.key);
            const active = hasActorReacted(post.reacciones, btn.key, currentActorKey);
            return (
              <button
                key={btn.key}
                type="button"
                title={btn.label}
                onClick={() => onReact(post.id, btn.key)}
                aria-pressed={active}
                className={`inline-flex min-h-[30px] items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap transition ${
                  active
                    ? btn.activeClass
                    : 'border-slate-200/80 bg-white/80 text-slate-600 hover:bg-white hover:text-slate-900'
                }`}
              >
                <span aria-hidden="true">{btn.emoji}</span>
                <span className="hidden sm:inline">{btn.label}</span>
                {count > 0 && (
                  <span className="font-mono text-[11px] font-bold tabular-nums">{count}</span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-[11px]">
          <button
            type="button"
            onClick={() => handleOpenThreadReply(rootThread, post)}
            className="inline-flex min-h-[30px] items-center gap-1 font-semibold text-[#075E54] hover:underline whitespace-nowrap"
          >
            <Reply className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{!isProfessor && isOwn ? 'Aclarar' : 'Responder'}</span>
          </button>

          {isProfessor && onModerate && post.id === rootThread.id && post.id.startsWith('remote-') && (
            <>
              <button
                type="button"
                onClick={() => onModerate(post.id, { fijado: !post.fijado })}
                className="inline-flex min-h-[30px] items-center gap-1 font-medium text-slate-600 hover:text-[#075E54] whitespace-nowrap"
              >
                {post.fijado ? (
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

              {(post.estado === 'duda' || post.estado === 'suspenso' || post.estado === 'resuelta') && (
                <button
                  type="button"
                  onClick={() =>
                    onModerate(post.id, {
                      estado: post.estado === 'resuelta' ? 'duda' : 'resuelta',
                    })
                  }
                  className="inline-flex min-h-[30px] items-center gap-1 font-medium text-emerald-700 hover:underline whitespace-nowrap"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{post.estado === 'resuelta' ? 'Reabrir' : 'Resuelta'}</span>
                </button>
              )}
            </>
          )}

          {isProfessor &&
            onDeletePost &&
            !isInitialProtected &&
            (confirmDeleteId === post.id ? (
              <span className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    onDeletePost(post.id);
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
                onClick={() => setConfirmDeleteId(post.id)}
                className="inline-flex min-h-[30px] items-center gap-1 text-red-600 hover:underline font-medium whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Eliminar</span>
              </button>
            ))}

          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 tabular-nums">
            <span>{post.fecha}</span>
            {isOwn && <CheckCheck className="h-3.5 w-3.5 text-[#0284C7]" aria-hidden="true" />}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Parameter-based Forum Evaluation Card (Student View) */}
      {!isProfessor && (
        <div className="rounded-xl border border-emerald-200 bg-white p-4 shadow-2xs">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Evaluación del Foro por Parámetros
                </h3>
                <span className="text-xs font-semibold text-emerald-700">
                  {forumEvaluation?.gradedByTeacher
                    ? '· Recalificado por el profesor'
                    : '· Evaluación automática activa (recalificable por el docente)'}
                </span>
              </div>
              <p className="text-xs text-slate-600">
                {forumEvaluation?.teacherFeedback ||
                  forumEvaluation?.resumen ||
                  'Participa con hilos propios, respuestas dentro de debates, estados (🤔/⏳/💡) y ejemplos reales.'}
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-right">
                <p className="text-[11px] font-semibold text-emerald-800">Nota Foro (Preg. 4)</p>
                <p className="font-mono text-lg font-bold text-emerald-900 tabular-nums">
                  {myForumPts} / {PREGUNTA4_FORUM_MAX_PTS} pts
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCriteriaDetails((v) => !v)}
                className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <span>{showCriteriaDetails ? 'Ocultar rúbrica' : 'Ver parámetros'}</span>
                {showCriteriaDetails ? (
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {showCriteriaDetails && (
            <div className="mt-3 grid grid-cols-1 gap-2 border-t border-slate-100 pt-3 sm:grid-cols-2 lg:grid-cols-4">
              {FORUM_LMS_CRITERIA.map((crit) => {
                const earned =
                  forumEvaluation?.criterios[
                    crit.id as keyof ForumEvaluationResult['criterios']
                  ] ?? 0;
                return (
                  <div
                    key={crit.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-800">
                      <span>{crit.label}</span>
                      <span className="font-mono text-emerald-700 tabular-nums">
                        {earned}/{crit.maxPuntos}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">{crit.detail}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* WhatsApp-style Chat Box Shell */}
      <div className="overflow-hidden rounded-2xl border border-slate-300 bg-[#EFEAE2] shadow-sm">
        {/* WhatsApp Top Bar */}
        <div className="flex flex-col gap-3 bg-[#075E54] px-4 py-3 text-white sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#128C7E] text-white shadow-inner">
              <MessageSquare className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3 className="truncate font-display text-sm font-bold sm:text-base">
                Sala de Debate IPU · 12mo 1 – 12mo 4
              </h3>
              <p className="truncate text-[11px] text-emerald-100 tabular-nums">
                {stats.rootCount} hilos · {stats.totalMessages} mensajes · {stats.openDoubtsCount}{' '}
                dudas abiertas · {stats.unreadCount} sin leer
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {stats.unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#128C7E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0E7266]"
              >
                <CheckCheck className="h-4 w-4" aria-hidden="true" />
                <span>Marcar leído</span>
              </button>
            )}
            <button
              type="button"
              onClick={onRefresh}
              disabled={syncing}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/25 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
          </div>
        </div>

        {/* Filter & Sort Strip */}
        <div className="flex flex-col gap-2 border-b border-slate-200 bg-white px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="tablist"
            aria-label="Filtrar conversaciones del chat"
          >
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
                className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition ${
                  filter === tab.id
                    ? 'border-[#075E54] bg-[#075E54] text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1.5 text-xs text-slate-600 self-start sm:self-center">
            <span>Orden:</span>
            <button
              type="button"
              onClick={() => setSortBy('actividad')}
              className={`min-h-[32px] rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                sortBy === 'actividad'
                  ? 'border-slate-800 bg-slate-800 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              Actividad
            </button>
            <button
              type="button"
              onClick={() => setSortBy('recientes')}
              className={`min-h-[32px] rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                sortBy === 'recientes'
                  ? 'border-slate-800 bg-slate-800 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              Recientes
            </button>
          </div>
        </div>

        {/* WhatsApp Scrollable Chat Stream */}
        <div
          className="max-h-[620px] overflow-y-auto px-3 py-4 sm:px-5 space-y-6"
          style={{
            backgroundImage:
              'radial-gradient(rgba(7, 94, 84, 0.06) 1px, transparent 1px)',
            backgroundSize: '18px 18px',
          }}
        >
          {filteredAndSortedRoots.length === 0 ? (
            <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white/95 p-6 text-center shadow-2xs">
              <MessageSquare className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
              <p className="mt-2 text-sm font-bold text-slate-800">
                No hay hilos en esta vista
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Cambia el filtro superior o inicia un nuevo hilo desde la caja inferior del chat.
              </p>
            </div>
          ) : (
            filteredAndSortedRoots.map(({ root, replies, threadIds, hasUnread }) => {
              const isInitialPrompt = root.id === 'foro-1';
              const rootStateMeta = STATE_LABELS[root.estado || 'debate'];
              const rootIsOwn = checkOwnMessage(root);
              const isExpanded = Boolean(expandedThreads[root.id]);
              const visibleReplies =
                replies.length > 3 && !isExpanded ? replies.slice(replies.length - 3) : replies;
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
                  {/* Thread Topic Pill Separator (like WhatsApp date/topic chip) */}
                  <div className="flex justify-center">
                    <div className="inline-flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-slate-200/80 bg-[#FFFFFF]/95 px-3 py-1 text-[11px] font-semibold text-slate-700 shadow-2xs">
                      {root.fijado && (
                        <span className="inline-flex items-center gap-1 text-[#075E54]">
                          <Pin className="h-3 w-3" aria-hidden="true" />
                          <span>Fijado ·</span>
                        </span>
                      )}
                      {hasUnread && (
                        <span className="inline-flex items-center gap-1 text-[#0F6CBF]">
                          <Sparkles className="h-3 w-3" aria-hidden="true" />
                          <span>Nuevo ·</span>
                        </span>
                      )}
                      <span>
                        {root.titulo || `Hilo de ${root.autor.split('(')[0].trim()}`}
                      </span>
                      <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                        ({replies.length} {replies.length === 1 ? 'respuesta' : 'respuestas'})
                      </span>
                    </div>
                  </div>

                  {/* Root Chat Bubble */}
                  <div className={`flex ${rootIsOwn ? 'justify-end' : 'justify-start'}`}>
                    <article
                      className={`w-full max-w-[94%] sm:max-w-[82%] rounded-2xl px-3.5 py-3 shadow-xs border ${
                        rootIsOwn
                          ? 'rounded-tr-xs border-emerald-200 bg-[#D9FDD3] text-slate-900'
                          : root.rol === 'profesor'
                          ? 'rounded-tl-xs border-teal-200 bg-white text-slate-900'
                          : 'rounded-tl-xs border-slate-200 bg-white text-slate-900'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                              root.rol === 'profesor'
                                ? 'bg-[#075E54] text-white'
                                : rootIsOwn
                                ? 'bg-emerald-700 text-white'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {getAuthorInitials(root.autor, root.rol)}
                          </span>
                          <span
                            className={`truncate font-bold ${
                              root.rol === 'profesor' ? 'text-[#075E54]' : 'text-slate-900'
                            }`}
                          >
                            {root.autor}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            · {root.rol === 'profesor' ? 'Docente' : 'Equipo'}
                          </span>
                        </div>

                        <span className={`text-[11px] font-semibold ${rootStateMeta.toneClass}`}>
                          <span aria-hidden="true">{rootStateMeta.emoji}</span> {rootStateMeta.label}
                        </span>
                      </div>

                      {root.titulo && (
                        <h4 className="mt-1.5 font-display text-sm font-bold text-slate-900">
                          {root.titulo}
                        </h4>
                      )}

                      <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                        {root.mensaje}
                      </p>

                      {renderReactionsAndActions(root, root, rootIsOwn, isInitialPrompt)}
                    </article>
                  </div>

                  {/* Older hidden replies toggle */}
                  {hiddenRepliesCount > 0 && (
                    <div className="flex justify-center">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedThreads((prev) => ({ ...prev, [root.id]: true }))
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-[#075E54] shadow-2xs hover:bg-slate-50"
                      >
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Ver {hiddenRepliesCount} respuesta(s) anteriores del hilo</span>
                      </button>
                    </div>
                  )}
                  {replies.length > 3 && isExpanded && (
                    <div className="flex justify-center">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedThreads((prev) => ({ ...prev, [root.id]: false }))
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-600 shadow-2xs hover:bg-slate-50"
                      >
                        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Contraer hilo</span>
                      </button>
                    </div>
                  )}

                  {/* Nested Reply Bubbles */}
                  {visibleReplies.length > 0 && (
                    <div className="space-y-2 pl-3 sm:pl-6">
                      {visibleReplies.map((reply) => {
                        const replyStateMeta = STATE_LABELS[reply.estado || 'debate'];
                        const replyIsOwn = checkOwnMessage(reply);
                        const replyUnread = unreadIds.has(reply.id);
                        const isInitialReply = reply.id === 'foro-2';

                        return (
                          <div
                            key={reply.id}
                            className={`flex ${replyIsOwn ? 'justify-end' : 'justify-start'}`}
                          >
                            <article
                              className={`w-full max-w-[92%] sm:max-w-[78%] rounded-2xl px-3.5 py-2.5 shadow-2xs border ${
                                replyIsOwn
                                  ? 'rounded-tr-xs border-emerald-200 bg-[#D9FDD3] text-slate-900'
                                  : replyUnread
                                  ? 'rounded-tl-xs border-[#075E54]/40 bg-white text-slate-900'
                                  : 'rounded-tl-xs border-slate-200 bg-white text-slate-900'
                              }`}
                            >
                              {/* WhatsApp-style Quoted Thread Preview inside Reply */}
                              <div className="mb-2 rounded-lg bg-slate-900/[0.05] px-2.5 py-1.5 text-[11px] text-slate-600">
                                <div className="flex items-center gap-1 font-bold text-[#075E54]">
                                  <CornerDownRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                                  <span className="truncate">
                                    En hilo: {root.titulo || root.autor.split('(')[0].trim()}
                                  </span>
                                </div>
                                <p className="mt-0.5 truncate text-slate-500">
                                  {root.mensaje.slice(0, 90)}
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold ${
                                      reply.rol === 'profesor'
                                        ? 'bg-[#075E54] text-white'
                                        : replyIsOwn
                                        ? 'bg-emerald-700 text-white'
                                        : 'bg-slate-200 text-slate-700'
                                    }`}
                                  >
                                    {getAuthorInitials(reply.autor, reply.rol)}
                                  </span>
                                  <span
                                    className={`truncate font-bold ${
                                      reply.rol === 'profesor' ? 'text-[#075E54]' : 'text-slate-900'
                                    }`}
                                  >
                                    {reply.autor}
                                  </span>
                                  {replyUnread && (
                                    <span className="text-[11px] font-bold text-[#0F6CBF]">
                                      · Nuevo
                                    </span>
                                  )}
                                </div>

                                <span
                                  className={`text-[11px] font-semibold ${replyStateMeta.toneClass}`}
                                >
                                  <span aria-hidden="true">{replyStateMeta.emoji}</span>{' '}
                                  {replyStateMeta.label}
                                </span>
                              </div>

                              <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                                {reply.mensaje}
                              </p>

                              {renderReactionsAndActions(reply, root, replyIsOwn, isInitialReply)}
                            </article>
                          </div>
                        );
                      })}

                      <div className="flex justify-end pt-1">
                        <button
                          type="button"
                          onClick={() => handleOpenThreadReply(root, visibleReplies[visibleReplies.length - 1] || root)}
                          className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-[#075E54]/25 bg-white px-3 py-1 text-[11px] font-semibold text-[#075E54] shadow-2xs hover:bg-emerald-50"
                        >
                          <Reply className="h-3 w-3" aria-hidden="true" />
                          <span>
                            {!isProfessor && checkOwnMessage(root)
                              ? 'Agregar aclaración'
                              : 'Responder otra vez en este hilo'}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Docked WhatsApp Bottom Composer Bar */}
        <form
          id="forum-composer-dock"
          onSubmit={(e) => void handleComposerSubmit(e)}
          className="border-t border-slate-200 bg-[#F0F2F5] p-3 sm:p-4 space-y-2.5"
        >
          {/* Active Thread Reply Quote Banner OR New Thread Title */}
          {replyingTo ? (
            <div className="flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs">
              <div className="min-w-0">
                <p className="font-bold text-[#075E54]">
                  Respondiendo en hilo: {replyingTo.threadTitle} · @{replyingTo.targetAuthor}
                </p>
                <p className="truncate text-slate-500">"{replyingTo.targetSnippet}..."</p>
              </div>
              <button
                type="button"
                onClick={handleCancelReply}
                aria-label="Cancelar respuesta en hilo"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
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
                placeholder={
                  isProfessor
                    ? 'Título del nuevo hilo (opcional para docente)...'
                    : 'Título del nuevo hilo (obligatorio para abrir tema nuevo)...'
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#075E54] focus:outline-hidden"
              />
            </div>
          )}

          {/* Collapsible WhatsApp-style Emoji & Pedagogical Mood Drawer */}
          {showEmojiTray && (
            <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Estado del aporte en el debate
                </span>
                <button
                  type="button"
                  onClick={() => setShowEmojiTray(false)}
                  aria-label="Cerrar panel de emojis"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {COMPOSER_STATES.map((st) => {
                  const selected = composerEstado === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      title={st.shortDesc}
                      onClick={() => {
                        setComposerEstado(st.id);
                      }}
                      className={`inline-flex min-h-[34px] items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold whitespace-nowrap transition ${
                        selected
                          ? 'border-[#075E54] bg-[#075E54] text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span aria-hidden="true">{st.emoji}</span>
                      <span>{st.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="border-t border-slate-100 pt-2">
                <p className="mb-1.5 text-[11px] font-semibold text-slate-500">
                  Insertar emoji en el mensaje
                </p>
                <div className="grid grid-cols-8 gap-1 sm:flex sm:flex-wrap">
                  {QUICK_CHAT_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => handleInsertEmojiAtCursor(em)}
                      aria-label={`Insertar emoji ${em}`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-lg transition hover:bg-slate-100 active:scale-95"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* WhatsApp-style Pill Input (Smiley inside left + Mensaje + Emerald Send) */}
          <div className="flex items-end gap-2">
            <div className="flex flex-1 items-end gap-1.5 rounded-3xl border border-slate-300 bg-white px-2.5 py-1.5 shadow-2xs focus-within:border-[#075E54]">
              <button
                type="button"
                onClick={() => setShowEmojiTray((v) => !v)}
                aria-expanded={showEmojiTray}
                aria-label="Abrir emojis y estado del mensaje"
                title="Emojis y estado del mensaje"
                className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition ${
                  showEmojiTray
                    ? 'bg-emerald-50 text-[#075E54]'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700'
                }`}
              >
                {composerEstado !== 'debate' ? (
                  <span className="text-lg leading-none" aria-hidden="true">
                    {COMPOSER_STATES.find((s) => s.id === composerEstado)?.emoji}
                  </span>
                ) : (
                  <Smile className="h-5 w-5" aria-hidden="true" />
                )}
              </button>

              <textarea
                ref={composerTextareaRef}
                id="forum-reply"
                rows={1}
                maxLength={1000}
                value={activeMessageValue}
                onPaste={(e) => {
                  if (!isProfessor) {
                    e.preventDefault();
                    setComposerGuardMsg(
                      'Pegado bloqueado: el foro evalúa comprensión genuina. Redacta tu mensaje directamente.'
                    );
                  }
                }}
                onDrop={(e) => {
                  if (!isProfessor) {
                    e.preventDefault();
                    setComposerGuardMsg('Arrastrar texto está deshabilitado en el foro académico.');
                  }
                }}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  if (!isProfessor && nextVal.length - activeMessageValue.length > 160) {
                    setComposerGuardMsg(
                      'Se detectó inserción masiva de texto. Redacta tu aporte paso a paso desde el teclado.'
                    );
                    return;
                  }
                  setComposerGuardMsg(null);
                  setActiveMessageValue(nextVal);
                }}
                placeholder={
                  replyingTo
                    ? `Responder en hilo a ${replyingTo.targetAuthor}...`
                    : 'Escribe tu mensaje o aporte al hilo...'
                }
                className="max-h-28 min-h-[36px] flex-1 resize-y border-0 bg-transparent py-1.5 text-sm leading-snug text-slate-900 placeholder:text-slate-400 focus:outline-hidden"
              />

              <button
                type="button"
                onClick={() => setShowEmojiTray((v) => !v)}
                title="Cambiar etiqueta de debate, duda o entendí"
                className="hidden sm:inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2 text-[11px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 whitespace-nowrap"
              >
                <span>{COMPOSER_STATES.find((s) => s.id === composerEstado)?.label}</span>
              </button>
            </div>

            <button
              type="submit"
              aria-label={replyingTo ? 'Enviar respuesta en hilo' : 'Publicar nuevo hilo'}
              disabled={submittingMessage || !activeMessageValue.trim()}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#00A884] text-white shadow-sm transition hover:bg-[#008F6F] disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              <Send className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1 font-medium text-amber-800">
              <Shield className="h-3 w-3 text-amber-600" aria-hidden="true" />
              <span>Sin copiar/pegar · Toca 🙂 para emojis o estado</span>
            </span>
            <span className="font-mono tabular-nums">{activeMessageValue.length}/1000</span>
          </div>

          {(composerGuardMsg || errorNotice) && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
              {composerGuardMsg || errorNotice}
            </p>
          )}
          {notice && !composerGuardMsg && !errorNotice && (
            <p className="text-xs font-medium text-emerald-700">{notice}</p>
          )}
        </form>
      </div>
    </div>
  );
};
