'use client';

import { useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  Upload,
  Globe,
  Trash2,
  FileText,
  FileSpreadsheet,
  File,
  CheckCircle2,
  Clock,
  AlertCircle,
  Loader2,
  Search,
  Plus,
} from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

// ─── Types ──────────────────────────────────────────────────────────────────

interface KBDocument {
  id: string;
  name: string;
  type: string;
  status: 'pending' | 'processing' | 'ready' | 'failed';
  mimeType?: string;
  sizeBytes?: number;
  chunkCount?: number;
  sourceUrl?: string;
  uploadedById?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

interface PaginatedResult<T> {
  data: T[];
  meta: { total: number; page: number; pageSize: number; totalPages: number };
}

interface SearchResult {
  content: string;
  score: number;
  documentId: string;
  documentName: string;
  chunkIndex: number;
}

// ─── API ────────────────────────────────────────────────────────────────────

async function fetchDocuments(
  params: Record<string, string> = {},
): Promise<PaginatedResult<KBDocument>> {
  const { data } = await apiClient.get<PaginatedResult<KBDocument>>('/knowledge-base/documents', {
    params: { pageSize: '50', ...params },
  });
  return data;
}

async function uploadDocument(file: File, name?: string): Promise<KBDocument> {
  const formData = new FormData();
  formData.append('file', file);
  if (name) formData.append('name', name);
  const { data } = await apiClient.post<KBDocument>('/knowledge-base/documents', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

async function scrapeUrl(url: string): Promise<KBDocument> {
  const { data } = await apiClient.post<KBDocument>('/knowledge-base/documents/scrape', { url });
  return data;
}

async function deleteDocument(id: string): Promise<void> {
  await apiClient.delete(`/knowledge-base/documents/${id}`);
}

async function semanticSearch(query: string, topK = 5): Promise<SearchResult[]> {
  const { data } = await apiClient.post<SearchResult[]>('/knowledge-base/search', { query, topK });
  return data;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

const statusConfig: Record<string, { label: string; color: string; icon: typeof Clock }> = {
  pending: { label: 'Pending', color: 'text-amber-500', icon: Clock },
  processing: { label: 'Processing', color: 'text-blue-500', icon: Loader2 },
  ready: { label: 'Ready', color: 'text-emerald-500', icon: CheckCircle2 },
  failed: { label: 'Failed', color: 'text-red-500', icon: AlertCircle },
};

function fileIcon(mimeType?: string) {
  if (!mimeType) return File;
  if (mimeType.includes('pdf')) return FileText;
  if (mimeType.includes('spreadsheet') || mimeType.includes('csv') || mimeType.includes('excel'))
    return FileSpreadsheet;
  return File;
}

function formatBytes(bytes?: number): string {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ─── Component ──────────────────────────────────────────────────────────────

export default function KnowledgeBasePage() {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showUploadDialog, setShowUploadDialog] = useState(false);
  const [showScrapeDialog, setShowScrapeDialog] = useState(false);
  const [scrapeUrl_, setScrapeUrl_] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[] | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [statusFilter, setStatusFilter] = useState('');

  const { data: docsData, isLoading } = useQuery({
    queryKey: ['kb-documents', statusFilter],
    queryFn: () => fetchDocuments(statusFilter ? { status: statusFilter } : {}),
    refetchInterval: 10000, // Poll every 10s for processing status
  });
  const documents = docsData?.data ?? [];

  const uploadMutation = useMutation({
    mutationFn: (file: File) => uploadDocument(file),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['kb-documents'] });
      setShowUploadDialog(false);
    },
  });

  const scrapeMutation = useMutation({
    mutationFn: () => scrapeUrl(scrapeUrl_),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['kb-documents'] });
      setShowScrapeDialog(false);
      setScrapeUrl_('');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteDocument,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['kb-documents'] }),
  });

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      uploadMutation.mutate(file);
    }
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;
    setIsSearching(true);
    try {
      const results = await semanticSearch(searchQuery);
      setSearchResults(results);
    } catch {
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  const readyCount = documents.filter((d) => d.status === 'ready').length;
  const processingCount = documents.filter(
    (d) => d.status === 'processing' || d.status === 'pending',
  ).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{ background: 'hsl(var(--primary)/0.12)' }}
          >
            <BookOpen className="w-5 h-5" style={{ color: 'var(--color-primary)' }} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[var(--color-text)]">Knowledge Base</h1>
            <p className="text-sm text-[var(--color-text-muted)]">
              Train your AI agent with documents, FAQs, and product info.
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={() => setShowScrapeDialog(true)}>
            <Globe className="w-4 h-4 mr-1.5" />
            Scrape URL
          </Button>
          <Button variant="primary" size="sm" onClick={() => setShowUploadDialog(true)}>
            <Upload className="w-4 h-4 mr-1.5" />
            Upload Document
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <p className="text-xs font-medium text-[var(--color-text-muted)] uppercase tracking-wide">
            Total Documents
          </p>
          <p className="text-2xl font-bold text-[var(--color-text)] mt-1">{documents.length}</p>
        </div>
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <p className="text-xs font-medium text-[var(--color-text-muted)] uppercase tracking-wide">
            Ready (Indexed)
          </p>
          <p className="text-2xl font-bold text-emerald-500 mt-1">{readyCount}</p>
        </div>
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <p className="text-xs font-medium text-[var(--color-text-muted)] uppercase tracking-wide">
            Processing
          </p>
          <p className="text-2xl font-bold text-blue-500 mt-1">{processingCount}</p>
        </div>
      </div>

      {/* Semantic Search */}
      <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
        <h3 className="text-sm font-semibold text-[var(--color-text)] mb-3">🔍 Semantic Search</h3>
        <div className="flex gap-2">
          <div className="flex-1">
            <Input
              placeholder="Ask a question about your knowledge base…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              leftIcon={<Search className="w-4 h-4" />}
            />
          </div>
          <Button
            variant="primary"
            size="sm"
            onClick={handleSearch}
            disabled={isSearching || !searchQuery.trim()}
          >
            {isSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Search'}
          </Button>
        </div>
        {searchResults !== null && (
          <div className="mt-4 space-y-3">
            {searchResults.length === 0 ? (
              <p className="text-sm text-[var(--color-text-muted)] text-center py-4">
                No results found.
              </p>
            ) : (
              searchResults.map((r, i) => (
                <div
                  key={i}
                  className="p-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-2)]"
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-medium text-[var(--color-primary)]">
                      {r.documentName}
                    </span>
                    <Badge variant="secondary" className="text-[10px]">
                      {(r.score * 100).toFixed(0)}% match
                    </Badge>
                  </div>
                  <p className="text-sm text-[var(--color-text)] leading-relaxed">{r.content}</p>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Status filters */}
      <div className="flex gap-2">
        {['', 'ready', 'processing', 'pending', 'failed'].map((s) => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={cn(
              'px-3 py-1.5 text-xs rounded-full font-medium transition-all',
              statusFilter === s
                ? 'bg-[var(--color-primary)] text-white'
                : 'bg-[var(--color-surface-2)] text-[var(--color-text-muted)] hover:bg-[var(--color-border)]',
            )}
          >
            {s === '' ? 'All' : s.charAt(0).toUpperCase() + s.slice(1)}
          </button>
        ))}
      </div>

      {/* Document list */}
      <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] divide-y divide-[var(--color-border)]">
        {isLoading ? (
          <div className="p-5 space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-16 rounded-xl" />
            ))}
          </div>
        ) : documents.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <BookOpen className="w-12 h-12 text-[var(--color-text-muted)] mb-3 opacity-30" />
            <p className="text-sm font-medium text-[var(--color-text-muted)]">No documents yet</p>
            <p className="text-xs text-[var(--color-text-muted)] mt-1">
              Upload a PDF, DOCX, or scrape a URL to get started.
            </p>
          </div>
        ) : (
          documents.map((doc) => {
            const cfg = statusConfig[doc.status] ?? statusConfig.pending;
            const StatusIcon = cfg.icon;
            const FileIcon = fileIcon(doc.mimeType);
            return (
              <div
                key={doc.id}
                className="flex items-center gap-4 px-5 py-4 hover:bg-[var(--color-surface-2)] transition-colors"
              >
                <div className="w-10 h-10 rounded-lg bg-[var(--color-surface-2)] flex items-center justify-center text-[var(--color-text-muted)]">
                  <FileIcon className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-[var(--color-text)] truncate">
                    {doc.name}
                  </p>
                  <div className="flex items-center gap-3 mt-0.5">
                    <span className="text-xs text-[var(--color-text-muted)]">
                      {formatBytes(doc.sizeBytes)}
                    </span>
                    {doc.chunkCount !== undefined && doc.chunkCount > 0 && (
                      <span className="text-xs text-[var(--color-text-muted)]">
                        {doc.chunkCount} chunks
                      </span>
                    )}
                    {doc.sourceUrl && (
                      <span className="text-xs text-[var(--color-text-muted)] truncate max-w-[200px]">
                        <Globe className="w-3 h-3 inline mr-0.5" />
                        {doc.sourceUrl}
                      </span>
                    )}
                    <span className="text-xs text-[var(--color-text-muted)]">
                      {new Date(doc.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <div className={cn('flex items-center gap-1.5 text-xs font-medium', cfg.color)}>
                    <StatusIcon
                      className={cn('w-3.5 h-3.5', doc.status === 'processing' && 'animate-spin')}
                    />
                    {cfg.label}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => {
                      if (confirm('Delete this document and all its indexed chunks?'))
                        deleteMutation.mutate(doc.id);
                    }}
                    className="text-[var(--color-error)]"
                    aria-label="Delete document"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Upload Dialog */}
      <Dialog
        open={showUploadDialog}
        onClose={() => setShowUploadDialog(false)}
        title="Upload Document"
      >
        <div className="space-y-4">
          <p className="text-sm text-[var(--color-text-muted)]">
            Upload a PDF, DOCX, XLSX, CSV, or TXT file. It will be automatically parsed, chunked,
            and embedded for AI search.
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.xlsx,.csv,.txt"
            onChange={handleFileSelect}
            className="hidden"
          />
          <div
            onClick={() => fileInputRef.current?.click()}
            className={cn(
              'border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all',
              'border-[var(--color-border)] hover:border-[var(--color-primary)] hover:bg-[hsl(var(--primary)/0.04)]',
            )}
          >
            {uploadMutation.isPending ? (
              <div className="flex flex-col items-center gap-2">
                <Loader2 className="w-8 h-8 text-[var(--color-primary)] animate-spin" />
                <p className="text-sm font-medium text-[var(--color-text)]">Uploading…</p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <Upload className="w-8 h-8 text-[var(--color-text-muted)]" />
                <p className="text-sm font-medium text-[var(--color-text)]">
                  Click to select a file
                </p>
                <p className="text-xs text-[var(--color-text-muted)]">
                  PDF, DOCX, XLSX, CSV, TXT — Max 50 MB
                </p>
              </div>
            )}
          </div>
        </div>
      </Dialog>

      {/* Scrape URL Dialog */}
      <Dialog
        open={showScrapeDialog}
        onClose={() => setShowScrapeDialog(false)}
        title="Scrape Web Page"
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            scrapeMutation.mutate();
          }}
        >
          <p className="text-sm text-[var(--color-text-muted)]">
            Enter a URL to scrape and index its content into the knowledge base.
          </p>
          <Input
            label="URL"
            type="url"
            value={scrapeUrl_}
            onChange={(e) => setScrapeUrl_(e.target.value)}
            placeholder="https://docs.example.com/faq"
            leftIcon={<Globe className="w-4 h-4" />}
            required
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" type="button" onClick={() => setShowScrapeDialog(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" isLoading={scrapeMutation.isPending}>
              Scrape & Index
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
