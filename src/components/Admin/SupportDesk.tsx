import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/router'
import axios from '@/utils/http/axios'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { ImagePlus, Loader2, Send, ShieldAlert, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'

const IMAGE_MAX = 4
const IMAGE_BYTES = 5 * 1024 * 1024

type ConversationRow = {
  id: number
  name: string
  email: string
  userId: number | null
  status: number
  awaitingReply: boolean
  preview: string
  lastMessageAt: string
  unread: number
}

type SupportMessage = {
  id: number
  sender: 'visitor' | 'admin'
  body: string
  images: { id: string; url: string }[]
  createdAt: string
}

type PendingFile = { key: string; file: File; preview: string }

const SupportDesk = () => {
  const router = useRouter()
  const [forbidden, setForbidden] = useState(false)
  const [filter, setFilter] = useState('waiting')
  const [query, setQuery] = useState('')
  const [rows, setRows] = useState<ConversationRow[]>([])
  const [waiting, setWaiting] = useState(0)
  const [activeId, setActiveId] = useState<number | null>(null)
  const [detail, setDetail] = useState<any>(null)
  const [messages, setMessages] = useState<SupportMessage[]>([])
  const [body, setBody] = useState('')
  const [pending, setPending] = useState<PendingFile[]>([])
  const [sending, setSending] = useState(false)
  const [drafting, setDrafting] = useState(false)
  const [error, setError] = useState('')
  const listRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const loadList = useCallback(async () => {
    try {
      const resp: any = await axios.get('/api/admin/support/conversations', {
        params: { filter, q: query },
      })
      if (resp?.result) {
        setForbidden(false)
        setRows(resp.data.conversations || [])
        setWaiting(Number(resp.data.waiting || 0))
      }
    } catch (e: any) {
      if (e?.response?.status === 401 || e?.response?.status === 403) setForbidden(true)
    }
  }, [filter, query])

  const loadMessages = useCallback(async (id: number) => {
    const resp: any = await axios.get('/api/admin/support/messages', { params: { id } })
    if (resp?.result) {
      setDetail(resp.data.conversation)
      setMessages(resp.data.messages || [])
    }
  }, [])

  useEffect(() => {
    void loadList()
    const timer = window.setInterval(() => void loadList(), 5000)
    return () => window.clearInterval(timer)
  }, [loadList])

  useEffect(() => {
    const fromQuery = Number(router.query.c)
    if (Number.isSafeInteger(fromQuery) && fromQuery > 0) setActiveId(fromQuery)
  }, [router.query.c])

  useEffect(() => {
    if (!activeId) return
    void loadMessages(activeId)
    const timer = window.setInterval(() => void loadMessages(activeId), 4000)
    return () => window.clearInterval(timer)
  }, [activeId, loadMessages])

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [messages.length, activeId])

  const addFiles = (files: FileList | File[]) => {
    const next = [...pending]
    for (const file of Array.from(files)) {
      if (next.length >= IMAGE_MAX) break
      if (!file.type.startsWith('image/') || file.size > IMAGE_BYTES) continue
      next.push({
        key: `${file.name}-${file.size}-${Math.random()}`,
        file,
        preview: URL.createObjectURL(file),
      })
    }
    setPending(next)
  }

  const send = async (e?: FormEvent) => {
    e?.preventDefault()
    if (!activeId) return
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
          throw new Error(uploaded?.message || 'Upload failed')
        }
        imageIds.push(uploaded.data.id)
      }
      const resp: any = await axios.post('/api/admin/support/reply', {
        conversation_id: activeId,
        body: text,
        images: imageIds,
      })
      if (!resp?.result) throw new Error(resp?.message || 'Reply failed')
      pending.forEach((p) => URL.revokeObjectURL(p.preview))
      setPending([])
      setBody('')
      await loadMessages(activeId)
      await loadList()
    } catch (err: any) {
      setError(err?.message || 'Reply failed')
    } finally {
      setSending(false)
    }
  }

  const draftReply = async () => {
    if (!activeId || drafting) return
    setDrafting(true)
    setError('')
    try {
      const resp: any = await axios.post('/api/admin/ai/support_draft', {
        conversation_id: activeId,
      })
      if (!resp?.result) throw new Error(resp?.message || 'Could not draft a reply')
      setBody(String(resp.data?.draft || ''))
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Could not draft a reply')
    } finally {
      setDrafting(false)
    }
  }

  const setStatus = async (status: 1 | 2) => {
    if (!activeId) return
    await axios.post('/api/admin/support/status', { conversation_id: activeId, status })
    await loadMessages(activeId)
    await loadList()
  }

  if (forbidden) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <div className="flex items-start gap-4 rounded-lg border border-destructive/30 bg-destructive/5 p-6">
          <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-destructive" />
          <div>
            <h1 className="text-lg font-semibold">Platform Administrator Access Required</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              You do not have permission to open the support desk.
            </p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-[calc(100vh-8rem)] min-h-[32rem] flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Support desk</h1>
          <p className="text-sm text-muted-foreground">
            Reply to visitor questions. {waiting} waiting.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {['waiting', 'open', 'closed', 'all'].map((key) => (
            <Button
              key={key}
              size="sm"
              variant={filter === key ? 'default' : 'outline'}
              onClick={() => setFilter(key)}
            >
              {key}
            </Button>
          ))}
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, email, message"
            className="h-8 w-56"
          />
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden rounded-xl border md:grid-cols-[280px_1fr]">
        <div className="overflow-y-auto border-b md:border-b-0 md:border-r">
          {rows.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">No conversations.</p>
          ) : (
            rows.map((row) => (
              <button
                key={row.id}
                type="button"
                onClick={() => {
                  setActiveId(row.id)
                  void router.replace({ pathname: '/admin/support', query: { c: row.id } }, undefined, {
                    shallow: true,
                  })
                }}
                className={cn(
                  'flex w-full flex-col gap-1 border-b px-3 py-3 text-left hover:bg-muted/60',
                  activeId === row.id && 'bg-muted'
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium">
                    {row.name || row.email || (row.userId ? `User #${row.userId}` : 'Guest')}
                  </span>
                  {row.unread > 0 ? <Badge>{row.unread}</Badge> : null}
                </div>
                <p className="truncate text-xs text-muted-foreground">{row.preview || '—'}</p>
                <p className="text-[10px] text-muted-foreground">
                  #{row.id} · {row.awaitingReply ? 'waiting' : row.status === 2 ? 'closed' : 'open'}
                </p>
              </button>
            ))
          )}
        </div>

        <div className="flex min-h-0 flex-col">
          {!activeId ? (
            <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
              Select a conversation
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
                <div>
                  <p className="text-sm font-semibold">
                    {detail?.name || detail?.email || 'Visitor'} #{activeId}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {detail?.email || 'no email'}
                    {detail?.userId ? ` · user #${detail.userId}` : ' · guest'}
                    {detail?.pageUrl ? ` · ${detail.pageUrl}` : ''}
                  </p>
                </div>
                {detail?.status === 2 ? (
                  <Button size="sm" variant="outline" onClick={() => void setStatus(1)}>
                    Reopen
                  </Button>
                ) : (
                  <Button size="sm" variant="outline" onClick={() => void setStatus(2)}>
                    Close
                  </Button>
                )}
              </div>
              <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={cn('flex', msg.sender === 'admin' ? 'justify-end' : 'justify-start')}
                  >
                    <div
                      className={cn(
                        'max-w-[80%] rounded-2xl px-3 py-2 text-sm',
                        msg.sender === 'admin' ? 'bg-primary text-primary-foreground' : 'bg-muted'
                      )}
                    >
                      {msg.body ? <p className="whitespace-pre-wrap break-words">{msg.body}</p> : null}
                      {msg.images?.length ? (
                        <div className="mt-2 grid grid-cols-2 gap-1">
                          {msg.images.map((img) => (
                            <a key={img.id} href={img.url} target="_blank" rel="noreferrer">
                              <img src={img.url} alt="" className="h-24 w-full rounded-md object-cover" />
                            </a>
                          ))}
                        </div>
                      ) : null}
                      <p className="mt-1 text-[10px] opacity-70">
                        {new Date(msg.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
              <form onSubmit={send} className="border-t p-3">
                {pending.length > 0 ? (
                  <div className="mb-2 flex flex-wrap gap-2">
                    {pending.map((item) => (
                      <img key={item.key} src={item.preview} alt="" className="h-14 w-14 rounded-md object-cover" />
                    ))}
                  </div>
                ) : null}
                {error ? <p className="mb-2 text-xs text-destructive">{error}</p> : null}
                <p className="mb-2 text-xs text-muted-foreground">
                  AI can draft a reply. Review it before sending. The model cannot release funds.
                </p>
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
                  placeholder="Reply with text, images, or both"
                  className="min-h-[72px] resize-none"
                />
                <div className="mt-2 flex items-center justify-between">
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
                    <Button type="button" variant="ghost" size="sm" onClick={() => fileRef.current?.click()}>
                      <ImagePlus className="h-4 w-4" />
                      Attach
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={drafting}
                      onClick={() => void draftReply()}
                    >
                      {drafting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                      Draft reply
                    </Button>
                  </div>
                  <Button type="submit" size="sm" disabled={sending}>
                    {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    Send
                  </Button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default SupportDesk
