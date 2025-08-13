'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import toast from 'react-hot-toast';
import { useAuth } from './authContext';

interface DocumentUpdate {
  documentId: string;
  operations: any[];
  content: string;
  userId: string;
  timestamp: string;
}

interface UserActivity {
  userId: string;
  userName: string;
  isTyping?: boolean;
  position?: number;
  selection?: any;
}

interface SocketContextType {
  socket: Socket | null;
  connected: boolean;
  joinDocument: (documentId: string) => void;
  leaveDocument: (documentId: string) => void;
  updateDocument: (documentId: string, operations: any[], content: string) => void;
  updateCursor: (documentId: string, position: number) => void;
  updateSelection: (documentId: string, selection: any) => void;
  startTyping: (documentId: string) => void;
  stopTyping: (documentId: string) => void;
  activeUsers: UserActivity[];
  onDocumentChange: (callback: (update: DocumentUpdate) => void) => void;
  onUserActivity: (callback: (activity: UserActivity) => void) => void;
}

const SocketContext = createContext<SocketContextType | undefined>(undefined);

export const SocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { token, user } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [activeUsers, setActiveUsers] = useState<UserActivity[]>([]);

  // Document change listeners
  const [documentChangeListeners, setDocumentChangeListeners] = useState<
    ((update: DocumentUpdate) => void)[]
  >([]);

  // User activity listeners
  const [userActivityListeners, setUserActivityListeners] = useState<
    ((activity: UserActivity) => void)[]
  >([]);

  useEffect(() => {
    if (token && user) {
      // Initialize socket connection
      const newSocket = io(process.env.NEXT_PUBLIC_SOCKET_URL!, {
        auth: {
          token: token
        }
      });

      newSocket.on('connect', () => {
        console.log('Connected to server:', newSocket.id);
        setConnected(true);
        toast.success('Connected to collaborative server');
      });

      newSocket.on('disconnect', () => {
        console.log('Disconnected from server');
        setConnected(false);
        toast.error('Disconnected from server');
      });

      newSocket.on('connect_error', (error) => {
        console.error('Connection error:', error);
        setConnected(false);
        toast.error('Failed to connect to collaborative server');
      });

      // Document events
      newSocket.on('document-joined', (data) => {
        console.log('Joined document:', data);
        setActiveUsers(data.activeUsers || []);
      });

      newSocket.on('document-changed', (update: DocumentUpdate) => {
        console.log('Document changed:', update);
        documentChangeListeners.forEach(listener => listener(update));
      });

      newSocket.on('user-joined', (userData) => {
        console.log('User joined:', userData);
        setActiveUsers(prev => [
          ...prev.filter(u => u.userId !== userData.userId),
          userData
        ]);
        toast.success(`${userData.userName} joined the document`);
      });

      newSocket.on('user-left', (userData) => {
        console.log('User left:', userData);
        setActiveUsers(prev => prev.filter(u => u.userId !== userData.userId));
        // Don't show toast for user leaving to avoid spam
      });

      newSocket.on('cursor-moved', (cursorData) => {
        userActivityListeners.forEach(listener => 
          listener({ 
            ...cursorData, 
            type: 'cursor' 
          })
        );
      });

      newSocket.on('selection-changed', (selectionData) => {
        userActivityListeners.forEach(listener => 
          listener({ 
            ...selectionData, 
            type: 'selection' 
          })
        );
      });

      newSocket.on('user-typing', (typingData) => {
        setActiveUsers(prev => {
          const updated = prev.map(user => 
            user.userId === typingData.userId 
              ? { ...user, isTyping: typingData.isTyping }
              : user
          );
          
          // Add user if not exists and they're typing
          if (typingData.isTyping && !updated.find(u => u.userId === typingData.userId)) {
            updated.push({
              userId: typingData.userId,
              userName: typingData.userName,
              isTyping: true
            });
          }
          
          return updated;
        });

        userActivityListeners.forEach(listener => 
          listener(typingData)
        );
      });

      newSocket.on('error', (error) => {
        console.error('Socket error:', error);
        toast.error(error.message || 'Socket error occurred');
      });

      setSocket(newSocket);

      return () => {
        newSocket.disconnect();
      };
    }

    return () => {
      setSocket(null);
      setConnected(false);
      setActiveUsers([]);
    };
  }, [token, user]);

  const joinDocument = (documentId: string) => {
    if (socket && connected) {
      socket.emit('join-document', documentId);
    }
  };

  const leaveDocument = (documentId: string) => {
    if (socket && connected) {
      socket.emit('leave-document', documentId);
    }
  };

  const updateDocument = (documentId: string, operations: any[], content: string) => {
    if (socket && connected) {
      socket.emit('document-update', {
        documentId,
        operations,
        content,
        userId: user?.id
      });
    }
  };

  const updateCursor = (documentId: string, position: number) => {
    if (socket && connected) {
      socket.emit('cursor-update', {
        documentId,
        position,
        userId: user?.id
      });
    }
  };

  const updateSelection = (documentId: string, selection: any) => {
    if (socket && connected) {
      socket.emit('selection-update', {
        documentId,
        selection,
        userId: user?.id
      });
    }
  };

  const startTyping = (documentId: string) => {
    if (socket && connected) {
      socket.emit('typing-start', documentId);
    }
  };

  const stopTyping = (documentId: string) => {
    if (socket && connected) {
      socket.emit('typing-stop', documentId);
    }
  };

  const onDocumentChange = (callback: (update: DocumentUpdate) => void) => {
    setDocumentChangeListeners(prev => [...prev, callback]);
    
    // Return cleanup function
    return () => {
      setDocumentChangeListeners(prev => prev.filter(cb => cb !== callback));
    };
  };

  const onUserActivity = (callback: (activity: UserActivity) => void) => {
    setUserActivityListeners(prev => [...prev, callback]);
    
    // Return cleanup function
    return () => {
      setUserActivityListeners(prev => prev.filter(cb => cb !== callback));
    };
  };

  const value = {
    socket,
    connected,
    joinDocument,
    leaveDocument,
    updateDocument,
    updateCursor,
    updateSelection,
    startTyping,
    stopTyping,
    activeUsers,
    onDocumentChange,
    onUserActivity,
  };

  return (
    <SocketContext.Provider value={value}>
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (context === undefined) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
};