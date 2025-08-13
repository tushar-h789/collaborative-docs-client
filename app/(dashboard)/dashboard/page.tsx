'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { api, useAuth } from '@/lib/authContext';
import { useSocket } from '@/lib/socketContext';

interface Document {
  id: string;
  title: string;
  content: string;
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
  owner: {
    id: string;
    name: string;
    email: string;
  };
  collaborators: any[];
}

interface DocumentsData {
  owned: Document[];
  collaborated: Document[];
}

export default function DashboardPage() {
  const { user, logout } = useAuth();
  const { connected } = useSocket();
  const [documents, setDocuments] = useState<DocumentsData>({ owned: [], collaborated: [] });
  const [loading, setLoading] = useState(true);
  const [newDocTitle, setNewDocTitle] = useState('');
  const [creatingDoc, setCreatingDoc] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (user) {
      fetchDocuments();
    }
  }, [user]);

  const fetchDocuments = async () => {
    try {
      const response = await api.get('/api/documents');
      setDocuments(response.data.documents);
    } catch (error) {
      console.error('Fetch documents error:', error);
      toast.error('Failed to load documents');
    } finally {
      setLoading(false);
    }
  };

  const createDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDocTitle.trim()) return;

    setCreatingDoc(true);
    try {
      const response = await api.post('/api/documents', {
        title: newDocTitle.trim(),
        content: '',
        isPublic: false
      });

      const newDoc = response.data.document;
      setDocuments(prev => ({
        ...prev,
        owned: [newDoc, ...prev.owned]
      }));

      setNewDocTitle('');
      toast.success('Document created successfully');
      router.push(`/document/${newDoc.id}`);
    } catch (error) {
      console.error('Create document error:', error);
      toast.error('Failed to create document');
    } finally {
      setCreatingDoc(false);
    }
  };

  const deleteDocument = async (docId: string) => {
    if (!confirm('Are you sure you want to delete this document?')) return;

    try {
      await api.delete(`/api/documents/${docId}`);
      setDocuments(prev => ({
        ...prev,
        owned: prev.owned.filter(doc => doc.id !== docId)
      }));
      toast.success('Document deleted successfully');
    } catch (error) {
      console.error('Delete document error:', error);
      toast.error('Failed to delete document');
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  if (!user) {
    router.push('/login');
    return null;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <div className="flex items-center space-x-4">
              <div className="h-8 w-8 bg-gradient-to-br from-blue-600 to-purple-600 rounded-lg flex items-center justify-center">
                <svg className="h-5 w-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              </div>
              <h1 className="text-xl font-semibold text-gray-900">Collaborative Docs</h1>
              <div className="flex items-center space-x-2">
                <div className={`h-2 w-2 rounded-full ${connected ? 'bg-green-500' : 'bg-red-500'}`}></div>
                <span className="text-sm text-gray-600">
                  {connected ? 'Connected' : 'Disconnected'}
                </span>
              </div>
            </div>
            
            <div className="flex items-center space-x-4">
              <span className="text-sm text-gray-600">Welcome, {user.name}!</span>
              <button
                onClick={logout}
                className="text-sm text-gray-600 hover:text-gray-900 font-medium"
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Create New Document */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-8">
          <h2 className="text-lg font-medium text-gray-900 mb-4">Create New Document</h2>
          <form onSubmit={createDocument} className="flex space-x-4">
            <input
              type="text"
              placeholder="Document title..."
              value={newDocTitle}
              onChange={(e) => setNewDocTitle(e.target.value)}
              className="flex-1 rounded-md border-0 py-2 px-3 text-gray-900 ring-1 ring-inset ring-gray-300 placeholder:text-gray-400 focus:ring-2 focus:ring-inset focus:ring-blue-600 sm:text-sm"
            />
            <button
              type="submit"
              disabled={!newDocTitle.trim() || creatingDoc}
              className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
            >
              {creatingDoc ? (
                <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
              ) : (
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                </svg>
              )}
              <span>{creatingDoc ? 'Creating...' : 'Create'}</span>
            </button>
          </form>
        </div>

        {loading ? (
          <div className="flex justify-center items-center py-12">
            <svg className="animate-spin h-8 w-8 text-gray-500" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Owned Documents */}
            <div>
              <h2 className="text-lg font-medium text-gray-900 mb-4">My Documents ({documents.owned.length})</h2>
              <div className="space-y-4">
                {documents.owned.length === 0 ? (
                  <div className="bg-white rounded-lg border border-gray-200 p-6 text-center">
                    <p className="text-gray-500">No documents yet. Create your first document above!</p>
                  </div>
                ) : (
                  documents.owned.map((doc) => (
                    <div key={doc.id} className="bg-white rounded-lg border border-gray-200 p-4 hover:shadow-md transition-shadow">
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <Link href={`/document/${doc.id}`} className="block">
                            <h3 className="font-medium text-gray-900 hover:text-blue-600 mb-1">
                              {doc.title}
                            </h3>
                            <p className="text-sm text-gray-500 mb-2">
                              Last updated: {formatDate(doc.updatedAt)}
                            </p>
                            <div className="flex items-center space-x-4 text-xs text-gray-400">
                              <span>{doc.collaborators.length} collaborator{doc.collaborators.length !== 1 ? 's' : ''}</span>
                              <span>{doc.isPublic ? 'Public' : 'Private'}</span>
                            </div>
                          </Link>
                        </div>
                        <button
                          onClick={() => deleteDocument(doc.id)}
                          className="text-red-600 hover:text-red-800 p-1"
                          title="Delete document"
                        >
                          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Collaborated Documents */}
            <div>
              <h2 className="text-lg font-medium text-gray-900 mb-4">Shared With Me ({documents.collaborated.length})</h2>
              <div className="space-y-4">
                {documents.collaborated.length === 0 ? (
                  <div className="bg-white rounded-lg border border-gray-200 p-6 text-center">
                    <p className="text-gray-500">No shared documents yet.</p>
                  </div>
                ) : (
                  documents.collaborated.map((doc) => (
                    <div key={doc.id} className="bg-white rounded-lg border border-gray-200 p-4 hover:shadow-md transition-shadow">
                      <Link href={`/document/${doc.id}`} className="block">
                        <h3 className="font-medium text-gray-900 hover:text-blue-600 mb-1">
                          {doc.title}
                        </h3>
                        <p className="text-sm text-gray-500 mb-2">
                          Owner: {doc.owner.name} • Last updated: {formatDate(doc.updatedAt)}
                        </p>
                        <div className="flex items-center space-x-4 text-xs text-gray-400">
                          <span>{doc.collaborators.length} collaborator{doc.collaborators.length !== 1 ? 's' : ''}</span>
                          <span>{doc.isPublic ? 'Public' : 'Private'}</span>
                        </div>
                      </Link>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}