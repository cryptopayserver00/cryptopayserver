import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react'
import { useRouter } from 'next/router'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'
import { Headset, ImagePlus, Loader2, MessageCircle, Send, X } from 'lucide-react'
import axios from '@/utils/http/axios'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useUserPresistStore } from '@/lib/store'
import { useUserStoreHydrated } from '@/hooks/usePersistedStoreHydration'
import { cn } from '@/lib/utils'

const IMAGE_MAX = 4
const IMAGE_BYTES = 5 * 1024 * 1024

type SupportImage = { id: string; url: string }
type SupportMessage = {
  id: number
  sender: 'visitor' | 'admin'
  body: string
  images: SupportImage[]
  createdAt: string
}

type PendingFile = { key: string; file: File; preview: string }

type SupportChatContextValue = {
  open: boolean
  unread: number
  openChat: () => void
  closeChat: () => void
}

const SupportChatContext = createContext<SupportChatContextValue | null>(null)

export function useSupportChat() {
  const ctx = useContext(SupportChatContext)
  if (!ctx) {
    throw new Error('useSupportChat must be used within SupportChatProvider')
  }
  return ctx
}

export function SupportChatProvider({
  children,
  enableSidebar,
}: {
  children: ReactNode
  enableSidebar: boolean
}) {
  const router = useRouter()
  const hydrated = useUserStoreHydrated()
  const { isLogin } = useUserPresistStore(useShallow((s) => ({ isLogin: s.isLogin })))
  const [open, setOpen] = useState(false)
  const [unread, setUnread] = useState(0)

  const hidden = router.pathname === '/admin/support'

  const refreshUnread = useCallback(async () => {
    try {
      const resp: any = await axios.get('/api/support/conversation')
      if (resp?.result) setUnread(Number(resp.data?.unread || 0))
    } catch {
      // Ignore polling errors; the panel shows its own error.
    }
  }, [])

  useEffect(() => {
    if (!hydrated || hidden) return
    void refreshUnread()
    const timer = window.setInterval(() => {
      if (!open) void refreshUnread()
    }, 20000)
    return () => window.clearInterval(timer)
  }, [hydrated, hidden, open, refreshUnread])

  const value = useMemo(
    () => ({
      open,
      unread,
      openChat: () => setOpen(true),
      closeChat: () => setOpen(false),
    }),
    [open, unread]
  )

  return (
    <SupportChatContext.Provider value={value}>
      {children}
      {hydrated && !hidden ? (
        <SupportChatWidget
          enableSidebar={enableSidebar}
          loggedIn={isLogin}
          onUnread={setUnread}
        />
      ) : null}
    </SupportChatContext.Provider>
  )
}

function SupportChatWidget({
  enableSidebar,
  loggedIn,
  onUnread,
}: {
  enableSidebar: boolean
  loggedIn: boolean
  onUnread: (n: number) => void
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const { open, unread, openChat, closeChat } = useSupportChat()
  const [messages, setMessages] = useState<SupportMessage[]>([])
  const [conversationId, setConversationId] = useState<number | null>(null)
  const [closed, setClosed] = useState(false)
  const [body, setBody] = useState('')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [pending, setPending] = useState<PendingFile[]>([])
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const load = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!opts?.silent) setLoading(true)
      try {
        const resp: any = await axios.get('/api/support/conversation')
        if (!resp?.result) {
          setError(resp?.message || t('supportChat.loadFailed'))
          return
        }
        const next: SupportMessage[] = Array.isArray(resp.data?.messages) ? resp.data.messages : []
        setMessages(next)
        setConversationId(resp.data?.conversation?.id ?? null)
        setClosed(resp.data?.conversation?.status === 2)
        onUnread(Number(resp.data?.unread || 0))
        const last = next[next.length - 1]
        if (open && last) {
          await axios.post('/api/support/read', { last_id: last.id })
          onUnread(0)
        }
      } catch {
        setError(t('supportChat.loadFailed'))
      } finally {
        setLoading(false)
      }
    },
    [onUnread, open, t]
  )

  useEffect(() => {
    if (!open) return
    void load()
    const timer = window.setInterval(() => void load({ silent: true }), 4000)
    return () => window.clearInterval(timer)
  }, [open, load])

  useEffect(() => {
    if (!open) return
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [messages, open, pending.length])

  useEffect(() => {
    return () => {
      pending.forEach((p) => URL.revokeObjectURL(p.preview))
    }
    // Only revoke on unmount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const addFiles = (files: FileList | File[]) => {
    const next = [...pending]
    for (const file of Array.from(files)) {
      if (next.length >= IMAGE_MAX) break
      if (!file.type.startsWith('image/')) continue
      if (file.size > IMAGE_BYTES) {
        setError(t('supportChat.imageTooLarge'))
        continue
      }
      next.push({
        key: `${file.name}-${file.size}-${file.lastModified}-${Math.random()}`,
        file,
        preview: URL.createObjectURL(file),
      })
    }
    setPending(next)
  }

  const removePending = (key: string) => {
    setPending((prev) => {
      const item = prev.find((p) => p.key === key)
      if (item) URL.revokeObjectURL(item.preview)
      return prev.filter((p) => p.key !== key)
    })
  }

  const send = async (e?: FormEvent) => {
    e?.preventDefault()
    const text = body.trim()
    if (!text && pending.length === 0) return
    setSending(true)
    setError('')
    try {
      const imageIds: string[] = []
      for (const item of pending) {
        const form = new FormData()
        form.append('file', item.file)
        const uploaded: any = await axios.post('/api/support/upload', form)
        if (!uploaded?.result || !uploaded.data?.id) {
          throw new Error(uploaded?.message || t('supportChat.uploadFailed'))
        }
        imageIds.push(uploaded.data.id)
      }
      const resp: any = await axios.post('/api/support/send', {
        body: text,
        images: imageIds,
        name: name.trim(),
        email: email.trim(),
        page: router.asPath.split('?')[0],
      })
      if (!resp?.result) {
        throw new Error(resp?.message || t('supportChat.sendFailed'))
      }
      pending.forEach((p) => URL.revokeObjectURL(p.preview))
      setPending([])
      setBody('')
      setClosed(false)
      await load({ silent: true })
    } catch (err: any) {
      setError(err?.message || t('supportChat.sendFailed'))
    } finally {
      setSending(false)
    }
  }

  const showGuestFab = !loggedIn
  const showLoggedInFallback = loggedIn && !enableSidebar

  return (
    <>
      {showGuestFab ? (
        <button
          type="button"
          onClick={open ? closeChat : openChat}
          aria-label={t('supportChat.open')}
          className="fixed bottom-4 right-4 z-[70] flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg hover:opacity-90"
        >
          {open ? <X className="h-5 w-5" /> : <MessageCircle className="h-5 w-5" />}
          {!open && unread > 0 ? (
            <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold text-white">
              {unread > 9 ? '9+' : unread}
            </span>
          ) : null}
        </button>
      ) : null}

      {showLoggedInFallback ? (
        <button
          type="button"
          onClick={open ? closeChat : openChat}
          className="fixed bottom-4 right-4 z-[70] inline-flex h-10 items-center gap-2 rounded-full border bg-background/95 px-3 text-sm font-medium shadow-lg backdrop-blur-md hover:bg-muted"
        >
          <Headset className="h-4 w-4" />
          {t('supportChat.help')}
          {unread > 0 ? (
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold text-white">
              {unread > 9 ? '9+' : unread}
            </span>
          ) : null}
        </button>
      ) : null}

      {open ? (
        <div
          className={cn(
            'fixed z-[71] flex flex-col overflow-hidden rounded-2xl border bg-card shadow-2xl',
            'bottom-20 right-4 h-[min(32rem,calc(100vh-6.5rem))] w-[min(24rem,calc(100vw-2rem))]'
          )}
        >
          <div className="flex items-center justify-between border-b px-4 py-3">
            <div>
              <p className="text-sm font-semibold">{t('supportChat.title')}</p>
              <p className="text-xs text-muted-foreground">{t('supportChat.subtitle')}</p>
            </div>
            <button
              type="button"
              onClick={closeChat}
              className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label={t('supportChat.close')}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-3 py-3">
            {loading && messages.length === 0 ? (
              <div className="flex justify-center py-8 text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            ) : null}
            {!loading && messages.length === 0 ? (
              <p className="px-2 py-6 text-center text-sm text-muted-foreground">
                {t('supportChat.empty')}
              </p>
            ) : null}
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={cn('flex', msg.sender === 'visitor' ? 'justify-end' : 'justify-start')}
              >
                <div
                  className={cn(
                    'max-w-[85%] rounded-2xl px-3 py-2 text-sm',
                    msg.sender === 'visitor'
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-foreground'
                  )}
                >
                  {msg.body ? <p className="whitespace-pre-wrap break-words">{msg.body}</p> : null}
                  {msg.images?.length ? (
                    <div className="mt-2 grid grid-cols-2 gap-1">
                      {msg.images.map((img) => (
                        <a key={img.id} href={img.url} target="_blank" rel="noreferrer">
                          <img
                            src={img.url}
                            alt=""
                            className="h-20 w-full rounded-md object-cover"
                          />
                        </a>
                      ))}
                    </div>
                  ) : null}
                  <p
                    className={cn(
                      'mt-1 text-[10px]',
                      msg.sender === 'visitor' ? 'text-primary-foreground/70' : 'text-muted-foreground'
                    )}
                  >
                    {new Date(msg.createdAt).toLocaleString()}
                  </p>
                </div>
              </div>
            ))}
            {closed ? (
              <p className="text-center text-xs text-muted-foreground">{t('supportChat.closed')}</p>
            ) : null}
          </div>

          <form onSubmit={send} className="border-t p-3">
            {!loggedIn && !conversationId ? (
              <div className="mb-2 grid grid-cols-2 gap-2">
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('supportChat.name')}
                  maxLength={120}
                />
                <Input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t('supportChat.email')}
                  maxLength={255}
                />
              </div>
            ) : null}
            {pending.length > 0 ? (
              <div className="mb-2 flex flex-wrap gap-2">
                {pending.map((item) => (
                  <div key={item.key} className="relative">
                    <img src={item.preview} alt="" className="h-14 w-14 rounded-md object-cover" />
                    <button
                      type="button"
                      onClick={() => removePending(item.key)}
                      className="absolute -right-1 -top-1 rounded-full bg-background p-0.5 shadow"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
            {error ? <p className="mb-2 text-xs text-destructive">{error}</p> : null}
            <Textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              onPaste={(e) => {
                const files = Array.from(e.clipboardData.files || [])
                if (files.length) {
                  e.preventDefault()
                  addFiles(files)
                }
              }}
              placeholder={t('supportChat.placeholder')}
              maxLength={2000}
              className="min-h-[72px] resize-none"
            />
            <div className="mt-2 flex items-center justify-between gap-2">
              <div>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/gif,image/webp"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) addFiles(e.target.files)
                    e.target.value = ''
                  }}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => fileRef.current?.click()}
                  disabled={pending.length >= IMAGE_MAX}
                >
                  <ImagePlus className="h-4 w-4" />
                  {t('supportChat.attach')}
                </Button>
              </div>
              <Button type="submit" size="sm" disabled={sending || (!body.trim() && pending.length === 0)}>
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {t('supportChat.send')}
              </Button>
            </div>
          </form>
        </div>
      ) : null}
    </>
  )
}
