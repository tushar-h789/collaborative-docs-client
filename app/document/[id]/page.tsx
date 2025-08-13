'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { api, useAuth } from '@/lib/authContext';
import { useSocket } from '@/lib/socketContext';

interface Document {
  id: string;
  title: string;
  content: string;
  isPublic: boolean;
  userRole: string;
  owner: {
    id: string;
    name: string;
    email: string;
  };
  collaborators: Array<{
    id: string;
    role: string;
    user: {
      id: string;
      name: string;
      email: string;
    };
  }>;
}

export default function DocumentEditorPage() {
  const params = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const { 
    joinDocument, 
    leaveDocument, 
    updateDocument, 
    updateCursor,
    startTyping,
    stopTyping,
    activeUsers,
    connected,
    onDocumentChange 
  } = useSocket();

  const [document, setDocument] = useState<Document | null>(null);
  const [content, setContent] = useState('');
  const [title, setTitle] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [collaboratorEmail, setCollaboratorEmail] = useState('');
  const [addingCollaborator, setAddingCollaborator] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const saveTimeoutRef = useRef<NodeJS.Timeout>();
  const typingTimeoutRef = useRef<NodeJS.Timeout>();

  const documentId = params.id as string;

  useEffect(() => {
    if (user && documentId) {
      fetchDocument();
      joinDocument(documentId);

      return () => {
        leaveDocument(documentId);
      };
    }
  }, [user, documentId, joinDocument, leaveDocument]);

  // Listen for document changes from other users
  useEffect(() => {
    const cleanup = onDocumentChange((update) => {
      if (update.documentId === documentId && update.userId !== user?.id) {
        setContent(update.content);
        toast.success(`Document updated by another user`);
      }
    });

    return cleanup;
  }, [documentId, user?.id, onDocumentChange]);

  const fetchDocument = async () => {
    try {
      const response = await api.get(`/api/documents/${documentId}`);
      const doc = response.data.document;
      setDocument(doc);
      setContent(doc.content);
      setTitle(doc.title);
    } catch (error: any) {
      console.error('Fetch document error:', error);
      if (error.response?.status === 404) {
        toast.error('Document not found');
        router.push('/dashboard');
      } else if (error.response?.status === 403) {
        toast.error('You do not have access to this document');
        router.push('/dashboard');
      } else {
        toast.error('Failed to load document');
      }
    } finally {
      setLoading(false);
    }
  };

  const canEdit = () => {
    if (!document || !user) return false;
    return document.owner.id === user.id || 
           document.userRole === 'EDITOR' || 
           document.userRole === 'ADMIN';
  };

  const debouncedSave = useCallback(() => {
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }

    saveTimeoutRef.current = setTimeout(async () => {
      if (!canEdit()) return;

      setSaving(true);
      try {
        await api.patch(`/api/documents/${documentId}`, {
          title,
          content
        });
        
        // Broadcast changes to other users
        updateDocument(documentId, [], content);
        
        setLastSaved(new Date());
        toast.success('Document saved');
      } catch (error) {
        console.error('Save error:', error);
        toast.error('Failed to save document');
      } finally {
        setSaving(false);
      }
    }, 1000); // Auto-save after 1 second of no typing
  }, [documentId, title, content, canEdit, updateDocument]);

  const handleContentChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    if (!canEdit()) {
      toast.error('You do not have edit permission');
      return;
    }

    const newContent = e.target.value;
    setContent(newContent);
    
    // Handle typing indicators
    startTyping(documentId);
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = setTimeout(() => {
      stopTyping(documentId);
    }, 2000);

    // Auto-save
    debouncedSave();

    // Update cursor position
    if (textareaRef.current) {
      updateCursor(documentId, textareaRef.current.selectionStart);
    }
  };

  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canEdit()) {
      toast.error('You do not have edit permission');
      return;
    }
    
    setTitle(e.target.value);
    debouncedSave();
  };

  const addCollaborator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collaboratorEmail.trim() || document?.owner.id !== user?.id) return;

    setAddingCollaborator(true);
    try {
      await api.post(`/api/documents/${documentId}/collaborators`, {
        email: collaboratorEmail.trim(),
        role: 'EDITOR'
      });

      setCollaboratorEmail('');
      toast.success('Collaborator added successfully');
      fetchDocument(); // Refresh to get updated collaborators list
    } catch (error: any) {
      console.error('Add collaborator error:', error);
      const message = error.response?.data?.error || 'Failed to add collaborator';
      toast.error(message);
    } finally {
      setAddingCollaborator(false);
    }
  };

  const removeCollaborator = async (collaboratorId: string) => {
    if (!confirm('Remove this collaborator?')) return;

    try {
      await api.delete(`/api/documents/${documentId}/collaborators/${collaboratorId}`);
      toast.success('Collaborator removed');
      fetchDocument();
    } catch (error) {
      console.error('Remove collaborator error:', error);
      toast.error('Failed to remove collaborator');
    }
  };

  if (!user) {
    router.push('/login');
    return null;
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="flex items-center space-x-2">
          <svg className="animate-spin h-6 w-6 text-blue-600" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <span className="text-gray-600">Loading document...</span>
        </div>
      </div>
    );
  }

  if (!document) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-3">
            <div className="flex items-center space-x-4">
              <Link 
                href="/dashboard"
                className="text-gray-600 hover:text-gray-900 flex items-center space-x-1"
              >
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                </svg>
                <span>Back</span>
              </Link>
              
              <input
                type="text"
                value={title}
                onChange={handleTitleChange}
                placeholder="Document title..."
                disabled={!canEdit()}
                className="text-lg font-medium text-gray-900 bg-transparent border-none outline-none focus:ring-0 disabled:text-gray-500"
              />
            </div>

            <div className="flex items-center space-x-4">
              {/* Connection Status */}
              <div className="flex items-center space-x-2">
                <div className={`h-2 w-2 rounded-full ${connected ? 'bg-green-500' : 'bg-red-500'}`}></div>
                <span className="text-sm text-gray-600">
                  {connected ? 'Connected' : 'Disconnected'}
                </span>
              </div>

              {/* Save Status */}
              <div className="flex items-center space-x-2">
                {saving ? (
                  <>
                    <svg className="animate-spin h-4 w-4 text-blue-600" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <span className="text-sm text-gray-600">Saving...</span>
                  </>
                ) : lastSaved ? (
                  <span className="text-sm text-gray-500">
                    Saved {lastSaved.toLocaleTimeString()}
                  </span>
                ) : null}
              </div>

              {/* Active Users */}
              {activeUsers.length > 0 && (
                <div className="flex items-center space-x-2">
                  <div className="flex -space-x-2">
                    {activeUsers.slice(0, 3).map((activeUser) => (
                      <div
                        key={activeUser.userId}
                        className="h-8 w-8 rounded-full bg-gradient-to-br from-blue-500 to-purple-500 flex items-center justify-center text-white text-xs font-medium border-2 border-white"
                        title={activeUser.userName}
                      >
                        {activeUser.userName.charAt(0).toUpperCase()}
                      </div>
                    ))}
                    {activeUsers.length > 3 && (
                      <div className="h-8 w-8 rounded-full bg-gray-500 flex items-center justify-center text-white text-xs font-medium border-2 border-white">
                        +{activeUsers.length - 3}
                      </div>
                    )}
                  </div>
                  <span className="text-sm text-gray-600">
                    {activeUsers.filter(u => u.isTyping).length > 0 && 
                      `${activeUsers.filter(u => u.isTyping).map(u => u.userName).join(', ')} typing...`
                    }
                  </span>
                </div>
              )}

              {/* User Role Badge */}
              <span className={`px-2 py-1 text-xs font-medium rounded-full ${
                document.owner.id === user.id 
                  ? 'bg-purple-100 text-purple-800' 
                  : document.userRole === 'EDITOR' || document.userRole === 'ADMIN'
                    ? 'bg-blue-100 text-blue-800'
                    : 'bg-gray-100 text-gray-800'
              }`}>
                {document.owner.id === user.id ? 'Owner' : document.userRole}
              </span>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Main Editor */}
          <div className="lg:col-span-3">
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
              <textarea
                ref={textareaRef}
                value={content}
                onChange={handleContentChange}
                placeholder={canEdit() ? "Start writing your document..." : "You can only view this document"}
                disabled={!canEdit()}
                className="w-full h-[calc(100vh-200px)] p-6 border-none outline-none resize-none font-mono text-sm leading-relaxed disabled:bg-gray-50 disabled:text-gray-600"
                style={{ minHeight: '600px' }}
              />
            </div>
          </div>

          {/* Sidebar */}
          <div className="lg:col-span-1 space-y-6">
            {/* Document Info */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
              <h3 className="font-medium text-gray-900 mb-3">Document Info</h3>
              <div className="space-y-2 text-sm">
                <div>
                  <span className="text-gray-500">Owner:</span>
                  <span className="ml-2 text-gray-900">{document.owner.name}</span>
                </div>
                <div>
                  <span className="text-gray-500">Visibility:</span>
                  <span className="ml-2 text-gray-900">{document.isPublic ? 'Public' : 'Private'}</span>
                </div>
                <div>
                  <span className="text-gray-500">Characters:</span>
                  <span className="ml-2 text-gray-900">{content.length.toLocaleString()}</span>
                </div>
                <div>
                  <span className="text-gray-500">Words:</span>
                  <span className="ml-2 text-gray-900">
                    {content.trim() ? content.trim().split(/\s+/).length.toLocaleString() : 0}
                  </span>
                </div>
              </div>
            </div>

            {/* Collaborators */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
              <h3 className="font-medium text-gray-900 mb-3">
                Collaborators ({document.collaborators.length})
              </h3>
              
              {/* Add Collaborator - Only for owner */}
              {document.owner.id === user.id && (
                <form onSubmit={addCollaborator} className="mb-4">
                  <div className="flex space-x-2">
                    <input
                      type="email"
                      placeholder="Email address"
                      value={collaboratorEmail}
                      onChange={(e) => setCollaboratorEmail(e.target.value)}
                      className="flex-1 text-sm rounded-md border-0 py-1.5 px-2 text-gray-900 ring-1 ring-inset ring-gray-300 placeholder:text-gray-400 focus:ring-2 focus:ring-inset focus:ring-blue-600"
                    />
                    <button
                      type="submit"
                      disabled={!collaboratorEmail.trim() || addingCollaborator}
                      className="px-3 py-1.5 bg-blue-600 text-white text-sm rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {addingCollaborator ? '...' : 'Add'}
                    </button>
                  </div>
                </form>
              )}

              {/* Collaborators List */}
              <div className="space-y-2">
                {document.collaborators.length === 0 ? (
                  <p className="text-sm text-gray-500">No collaborators yet</p>
                ) : (
                  document.collaborators.map((collab) => (
                    <div key={collab.id} className="flex items-center justify-between">
                      <div>
                        <div className="text-sm font-medium text-gray-900">
                          {collab.user.name}
                        </div>
                        <div className="text-xs text-gray-500">
                          {collab.user.email} • {collab.role}
                        </div>
                      </div>
                      {document.owner.id === user.id && (
                        <button
                          onClick={() => removeCollaborator(collab.user.id)}
                          className="text-red-600 hover:text-red-800 p-1"
                          title="Remove collaborator"
                        >
                          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Active Users */}
            {activeUsers.length > 0 && (
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
                <h3 className="font-medium text-gray-900 mb-3">
                  Active Now ({activeUsers.length})
                </h3>
                <div className="space-y-2">
                  {activeUsers.map((activeUser) => (
                    <div key={activeUser.userId} className="flex items-center space-x-2">
                      <div className="h-6 w-6 rounded-full bg-gradient-to-br from-green-500 to-blue-500 flex items-center justify-center text-white text-xs font-medium">
                        {activeUser.userName.charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1">
                        <div className="text-sm font-medium text-gray-900">
                          {activeUser.userName}
                        </div>
                        {activeUser.isTyping && (
                          <div className="text-xs text-green-600">Typing...</div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}