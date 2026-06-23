/**
 * ANCHOR: component_upload_zone
 * PURPOSE: Drag-and-drop file upload zone with progress indicator
 * Dependencies: react, lucide-react, types
 * CRITICAL:
 *   - Accept PDF, DOC, DOCX, TXT, MD files
 *   - Show upload progress
 *   - Display validation errors
 */

'use client';

import { useCallback, useState } from 'react';
import { Upload, File, X, Loader2, CheckCircle, AlertCircle, FileText, Sparkles, Settings2, Layers, Brain } from 'lucide-react';
import { useDocumentStore, type ChunkingStrategy } from '@/stores/document-store';

export function UploadZone() {
  const [isDragging, setIsDragging] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [chunkingStrategy, setChunkingStrategy] = useState<ChunkingStrategy>('FIXED_SIZE');
  const [chunkSize, setChunkSize] = useState(1000);
  const [chunkOverlap, setChunkOverlap] = useState(100);
  const { uploadProgress, setUploadProgress, addDocument, chunkingSettings, setChunkingSettings } = useDocumentStore();

  const ALLOWED_TYPES = [
    'application/pdf',
    'text/plain',
    'text/markdown',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ];
  const ALLOWED_EXTENSIONS = '.pdf,.doc,.docx,.txt,.md';

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    setUploadError(null);

    const droppedFile = e.dataTransfer.files[0];
    if (ALLOWED_TYPES.includes(droppedFile?.type || '')) {
      if (droppedFile.size > 50 * 1024 * 1024) {
        setUploadError('File exceeds 50MB limit');
        return;
      }
      setFile(droppedFile);
    } else {
      setUploadError('Only PDF, DOC, DOCX, TXT, and MD files are allowed');
    }
  }, [ALLOWED_TYPES]);

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) {
      return;
    }
    if (ALLOWED_TYPES.includes(selectedFile.type)) {
      if (selectedFile.size > 50 * 1024 * 1024) {
        setUploadError('File exceeds 50MB limit');
        return;
      }
      setFile(selectedFile);
    } else {
      setUploadError('Only PDF, DOC, DOCX, TXT, and MD files are allowed');
    }
  }, [ALLOWED_TYPES]);

  const handleUpload = async () => {
    if (!file) return;

    if (chunkingStrategy === 'FIXED_SIZE' && (chunkSize < 100 || chunkSize > 10000)) {
      setUploadError('Chunk size must be between 100 and 10000 characters');
      return;
    }
    if (chunkingStrategy === 'FIXED_SIZE' && (chunkOverlap < 0 || chunkOverlap > 1000)) {
      setUploadError('Overlap must be between 0 and 1000 characters');
      return;
    }

    setIsUploading(true);
    setUploadError(null);
    setUploadProgress(0);

    try {
      const arrayBuffer = await file.arrayBuffer();
      const base64 = btoa(
        new Uint8Array(arrayBuffer).reduce(
          (data, byte) => data + String.fromCharCode(byte),
          ''
        )
      );

      setUploadProgress(20);

      const uploadData: Record<string, unknown> = {
        filename: file.name,
        mimeType: file.type,
        data: base64,
        chunkingStrategy: chunkingStrategy,
      };

      if (chunkingStrategy === 'FIXED_SIZE') {
        uploadData.chunkSize = chunkSize;
        uploadData.chunkOverlap = chunkOverlap;
      }

      const response = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(uploadData),
      });

      setUploadProgress(60);

      const result = await response.json();

      if (result.error) {
        setUploadError(result.error.message);
        return;
      }

      setUploadProgress(100);

      addDocument({
        id: result.data.documentId,
        filename: result.data.filename,
        status: 'pending',
        progress: 0,
        createdAt: new Date(),
        chunkingStrategy: chunkingStrategy,
        chunkSize: chunkingStrategy === 'FIXED_SIZE' ? chunkSize : undefined,
        chunkOverlap: chunkingStrategy === 'FIXED_SIZE' ? chunkOverlap : undefined,
      });

      setFile(null);
      setUploadProgress(0);

      setTimeout(() => {
        const pollStatus = setInterval(async () => {
          try {
            const statusRes = await fetch(`/api/status?id=${result.data.documentId}`);
            const statusData = await statusRes.json();

            if (statusData.data) {
              const { updateDocument } = useDocumentStore.getState();
              updateDocument(result.data.documentId, {
                status: statusData.data.status.toLowerCase(),
                progress: statusData.data.progress,
                error: statusData.data.error,
              });

              if (statusData.data.status === 'COMPLETED' || statusData.data.status === 'FAILED') {
                clearInterval(pollStatus);
              }
            }
          } catch {
            clearInterval(pollStatus);
          }
        }, 2000);

        return () => clearInterval(pollStatus);
      }, 1000);
    } catch (error) {
      console.error('Upload failed:', error);
      setUploadError('Upload failed. Please try again.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleClear = () => {
    setFile(null);
    setUploadProgress(0);
    setUploadError(null);
  };

  return (
    <div
      className={`
        relative rounded-xl border-2 border-dashed transition-all duration-300 cursor-pointer
        ${isDragging
          ? 'border-primary bg-primary/5 scale-[1.02]'
          : 'border-border hover:border-primary/50 hover:bg-muted/30'
        }
        ${file ? 'border-solid border-primary/50 bg-primary/5' : ''}
      `}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div className="p-6">
        {file ? (
          <div className="space-y-5">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary/20 to-accent/20 flex items-center justify-center flex-shrink-0">
                <FileText className="h-6 w-6 text-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium truncate">{file.name}</p>
                <p className="text-sm text-muted-foreground">
                  {(file.size / 1024 / 1024).toFixed(2)} MB
                </p>
              </div>
            </div>

            {uploadError && (
              <div className="flex items-center gap-2 p-3 rounded-lg bg-destructive/10 text-destructive animate-fade-in">
                <AlertCircle className="h-4 w-4 flex-shrink-0" />
                <p className="text-sm">{uploadError}</p>
              </div>
            )}

            {uploadProgress > 0 && uploadProgress < 100 && (
              <div className="space-y-2 animate-fade-in">
                <div className="progress-bar">
                  <div
                    className="progress-bar-fill"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
                <p className="text-xs text-muted-foreground text-center">
                  Uploading... {uploadProgress}%
                </p>
              </div>
            )}

            {uploadProgress === 100 && (
              <div className="flex items-center justify-center gap-2 text-success animate-fade-in">
                <CheckCircle className="h-4 w-4" />
                <p className="text-sm font-medium">Processing started</p>
              </div>
            )}

            {showSettings && (
              <div className="border-t border-border pt-4 mt-4 animate-fade-in">
                <div className="flex items-center gap-2 mb-3">
                  <Settings2 className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm font-medium">Chunking Settings</span>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">Strategy</label>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setChunkingStrategy('FIXED_SIZE')}
                        className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg border text-sm transition-all ${
                          chunkingStrategy === 'FIXED_SIZE'
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-border hover:border-primary/50'
                        }`}
                      >
                        <Layers className="h-4 w-4" />
                        Fixed Size
                      </button>
                      <button
                        type="button"
                        onClick={() => setChunkingStrategy('SEMANTIC')}
                        className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg border text-sm transition-all ${
                          chunkingStrategy === 'SEMANTIC'
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-border hover:border-primary/50'
                        }`}
                      >
                        <Brain className="h-4 w-4" />
                        AI Semantic
                      </button>
                    </div>
                  </div>

                  {chunkingStrategy === 'FIXED_SIZE' && (
                    <>
                      <div>
                        <label className="text-xs text-muted-foreground mb-1 block">Chunk Size (characters)</label>
                        <input
                          type="number"
                          value={chunkSize}
                          onChange={(e) => setChunkSize(parseInt(e.target.value) || 1000)}
                          className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm"
                        />
                        {chunkSize < 100 && (
                          <p className="text-xs text-destructive mt-1">Minimum chunk size is 100 characters</p>
                        )}
                        {chunkSize > 10000 && (
                          <p className="text-xs text-destructive mt-1">Maximum chunk size is 10000 characters</p>
                        )}
                      </div>
                      <div>
                        <label className="text-xs text-muted-foreground mb-1 block">Overlap (characters)</label>
                        <input
                          type="number"
                          value={chunkOverlap}
                          onChange={(e) => setChunkOverlap(parseInt(e.target.value) || 0)}
                          className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm"
                        />
                        {chunkOverlap < 0 && (
                          <p className="text-xs text-destructive mt-1">Overlap cannot be negative</p>
                        )}
                        {chunkOverlap > 1000 && (
                          <p className="text-xs text-destructive mt-1">Maximum overlap is 1000 characters</p>
                        )}
                      </div>
                    </>
                  )}

                  {chunkingStrategy === 'SEMANTIC' && (
                    <div className="text-xs text-muted-foreground bg-muted/50 rounded-lg p-3">
                      <p>AI will analyze your document and split it at logical boundaries (paragraphs, sections, headers) for better context understanding.</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <button
                onClick={(e) => { e.stopPropagation(); handleUpload(); }}
                disabled={isUploading}
                className="btn btn-primary flex-1"
              >
                {isUploading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Uploading...
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4" />
                    Upload
                  </>
                )}
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); setShowSettings(!showSettings); }}
                className={`btn btn-secondary ${showSettings ? 'bg-primary/10' : ''}`}
                disabled={isUploading}
              >
                <Settings2 className="h-4 w-4" />
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); handleClear(); }}
                className="btn btn-secondary"
                disabled={isUploading}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="text-center py-4">
            <div className={`
              w-16 h-16 rounded-2xl mx-auto mb-4 flex items-center justify-center
              transition-all duration-300
              ${isDragging
                ? 'bg-primary/20 scale-110 animate-pulse-glow'
                : 'bg-muted'
              }
            `}>
              <Upload className={`h-7 w-7 transition-colors ${isDragging ? 'text-primary' : 'text-muted-foreground'}`} />
            </div>

            <p className="font-medium mb-1">Drop document here or click to upload</p>
            <p className="text-sm text-muted-foreground mb-4">
              Supported: PDF, DOC, DOCX, TXT, MD (max 50MB)
            </p>

            {uploadError && (
              <div className="flex items-center justify-center gap-2 text-destructive mb-4 animate-fade-in">
                <AlertCircle className="h-4 w-4" />
                <p className="text-sm">{uploadError}</p>
              </div>
            )}

            <input
              type="file"
              accept={ALLOWED_EXTENSIONS}
              className="hidden"
              id="file-upload"
              onChange={handleFileSelect}
            />
            <label
              htmlFor="file-upload"
              className="btn btn-primary cursor-pointer"
            >
              <Sparkles className="h-4 w-4" />
              Select File
            </label>
          </div>
        )}
      </div>
    </div>
  );
}