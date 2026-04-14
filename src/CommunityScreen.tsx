import React, { useState, useEffect, useRef } from 'react';
import { collection, onSnapshot, addDoc, serverTimestamp, query, orderBy, doc, getDoc, updateDoc, arrayUnion, arrayRemove, increment, deleteDoc } from 'firebase/firestore';
import { db } from './firebase';
import { useAuth } from './AuthContext';
import { Send, Loader2, X, MessageCircle, MapPin, Plus, Users, ChevronLeft, Image as ImageIcon, Calendar, Search, HeartHandshake, MessageSquare } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { handleFirestoreError, OperationType } from './lib/firestoreErrorHandler';
import { ConfirmModal } from './components/ConfirmModal';

interface ChatGroup {
  id: string;
  name: string;
  description: string;
  category: string;
  createdBy: string;
  createdAt: any;
  updatedAt?: any;
  lastMessage?: string;
  members: string[];
  isPublic?: boolean;
  participantDetails?: Record<string, { name: string, avatar: string }>;
}

interface GroupMessage {
  id: string;
  authorId: string;
  authorName: string;
  authorPhoto: string;
  text: string;
  imageUrl?: string;
  createdAt: any;
}

const CATEGORIES = [
  { id: 'women', label: 'Phụ nữ', color: 'bg-pink-500' },
  { id: 'lgbt', label: 'LGBTQ+', color: 'bg-purple-500' },
  { id: 'pwd', label: 'Người khuyết tật', color: 'bg-blue-500' },
  { id: 'general', label: 'Chung', color: 'bg-gray-500' }
];

const MOCK_EVENTS = [
  { id: '1', title: 'Hội thảo trực tuyến: Chăm sóc sức khỏe tinh thần', date: '15/04/2026', time: '19:00', location: 'Online (Zoom)', category: 'general', attendees: 120 },
  { id: '2', title: 'Gặp mặt cộng đồng LGBTQ+ Hà Nội', date: '18/04/2026', time: '14:00', location: 'The Coffee House, Hai Bà Trưng', category: 'lgbt', attendees: 45 },
  { id: '3', title: 'Workshop: Kỹ năng tự vệ cho phái nữ', date: '20/04/2026', time: '09:00', location: 'Nhà văn hóa Thanh Niên', category: 'women', attendees: 80 },
  { id: '4', title: 'Ngày hội việc làm hòa nhập', date: '25/04/2026', time: '08:00', location: 'Trung tâm triển lãm SECC', category: 'pwd', attendees: 300 },
];

export default function CommunityScreen() {
  const { user } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  
  const [activeTab, setActiveTab] = useState<'forum' | 'groups' | 'events' | 'messages'>('forum');
  const [activeForumFilter, setActiveForumFilter] = useState<string>('all');
  const [groups, setGroups] = useState<ChatGroup[]>([]);
  const [directChats, setDirectChats] = useState<ChatGroup[]>([]);
  const [posts, setPosts] = useState<any[]>([]);
  
  const [selectedGroup, setSelectedGroup] = useState<ChatGroup | null>(null);
  const [selectedPost, setSelectedPost] = useState<any | null>(null);
  const [messages, setMessages] = useState<GroupMessage[]>([]);
  const [postComments, setPostComments] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [newPostContent, setNewPostContent] = useState('');
  const [image, setImage] = useState<string | null>(null);
  
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);
  const [isCreatingPost, setIsCreatingPost] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [newGroupCategory, setNewGroupCategory] = useState('general');
  const [postCategory, setPostCategory] = useState('general');
  
  const [userNickname, setUserNickname] = useState('');
  const [userAvatar, setUserAvatar] = useState('');
  const [loading, setLoading] = useState(false);
  
  const [activePostMenu, setActivePostMenu] = useState<string | null>(null);
  const [reportingPostId, setReportingPostId] = useState<string | null>(null);
  const [isReporting, setIsReporting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ type: 'post' | 'comment', id: string, parentId?: string } | null>(null);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleReportPost = async () => {
    if (!user || !reportingPostId) return;
    setIsReporting(true);
    try {
      await addDoc(collection(db, 'reports'), {
        postId: reportingPostId,
        reporterId: user.uid,
        createdAt: serverTimestamp()
      });
      alert('Báo cáo của bạn đã được gửi thành công. Chúng tôi sẽ xem xét sớm nhất có thể.');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'reports');
      alert('Có lỗi xảy ra khi gửi báo cáo. Vui lòng thử lại sau.');
    } finally {
      setIsReporting(false);
      setReportingPostId(null);
      setActivePostMenu(null);
    }
  };

  useEffect(() => {
    if (user) {
      getDoc(doc(db, 'users', user.uid)).then(docSnap => {
        if (docSnap.exists()) {
          if (docSnap.data().nickname) setUserNickname(docSnap.data().nickname);
          if (docSnap.data().customAvatar) setUserAvatar(docSnap.data().customAvatar);
        }
      });
    }
  }, [user]);

  useEffect(() => {
    const qGroups = query(collection(db, 'chat_groups'), orderBy('createdAt', 'desc'));
    const unsubGroups = onSnapshot(qGroups, (snapshot) => {
      const allGroups = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ChatGroup));
      setGroups(allGroups.filter(g => g.category !== 'direct'));
      
      const dChats = allGroups.filter(g => g.category === 'direct' && g.members?.includes(user?.uid || ''));
      // Sort direct chats by updatedAt descending
      dChats.sort((a, b) => {
        const timeA = a.updatedAt?.toMillis?.() || a.createdAt?.toMillis?.() || 0;
        const timeB = b.updatedAt?.toMillis?.() || b.createdAt?.toMillis?.() || 0;
        return timeB - timeA;
      });
      setDirectChats(dChats);
    });

    const qPosts = query(collection(db, 'posts'), orderBy('createdAt', 'desc'));
    const unsubPosts = onSnapshot(qPosts, (snapshot) => {
      const postsData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setPosts(postsData);
    });

    return () => {
      unsubGroups();
      unsubPosts();
    };
  }, []);

  useEffect(() => {
    if (selectedPost) {
      const q = query(collection(db, 'posts', selectedPost.id, 'comments'), orderBy('createdAt', 'asc'));
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const commentsData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setPostComments(commentsData);
      });
      return () => unsubscribe();
    }
  }, [selectedPost]);

  useEffect(() => {
    if (selectedGroup) {
      const q = query(
        collection(db, 'chat_groups', selectedGroup.id, 'messages'),
        orderBy('createdAt', 'asc')
      );
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const msgs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as GroupMessage));
        setMessages(msgs);
        setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
      });
      return () => unsubscribe();
    }
  }, [selectedGroup]);

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newGroupName.trim()) return;
    setLoading(true);
    try {
      const docRef = await addDoc(collection(db, 'chat_groups'), {
        name: newGroupName.trim(),
        description: newGroupDesc.trim(),
        category: newGroupCategory,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        members: [user.uid],
        isPublic: true
      });
      setNewGroupName('');
      setNewGroupDesc('');
      setIsCreatingGroup(false);
      setSelectedGroup({ id: docRef.id, name: newGroupName.trim(), description: newGroupDesc.trim(), category: newGroupCategory, createdBy: user.uid, members: [user.uid], createdAt: new Date() } as ChatGroup);
    } catch (error) {
      console.error("Error creating group", error);
    } finally {
      setLoading(false);
    }
  };

  const handleJoinGroup = async (group: ChatGroup) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'chat_groups', group.id), {
        members: arrayUnion(user.uid)
      });
      setSelectedGroup(group);
    } catch (error) {
      console.error("Error joining group", error);
    }
  };

  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 800;
        const MAX_HEIGHT = 800;
        let width = img.width;
        let height = img.height;
        if (width > height) {
          if (width > MAX_WIDTH) { height *= MAX_WIDTH / width; width = MAX_WIDTH; }
        } else {
          if (height > MAX_HEIGHT) { width *= MAX_HEIGHT / height; height = MAX_HEIGHT; }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);
        setImage(canvas.toDataURL('image/jpeg', 0.6));
      };
      img.src = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || (!newPostContent.trim() && !image)) return;
    setLoading(true);
    try {
      await addDoc(collection(db, 'posts'), {
        authorId: user.uid,
        authorName: userNickname || user.displayName || 'Anonymous',
        authorPhoto: userAvatar || user.photoURL || '',
        content: newPostContent.trim(),
        imageUrl: image || '',
        category: postCategory,
        createdAt: serverTimestamp()
      });
      setNewPostContent('');
      setImage(null);
      setIsCreatingPost(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'posts');
    } finally {
      setLoading(false);
    }
  };

  const handleAddPostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedPost || !newMessage.trim()) return;
    const text = newMessage.trim();
    setNewMessage('');
    try {
      await addDoc(collection(db, 'posts', selectedPost.id, 'comments'), {
        authorId: user.uid,
        authorName: userNickname || user.displayName || 'Anonymous',
        authorPhoto: userAvatar || user.photoURL || '',
        text,
        createdAt: serverTimestamp()
      });
      
      await updateDoc(doc(db, 'posts', selectedPost.id), {
        commentCount: increment(1)
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `posts/${selectedPost.id}/comments`);
    }
  };

  const handleToggleSupport = async (post: any) => {
    if (!user) return;
    const isSupported = post.supports?.includes(user.uid);
    try {
      await updateDoc(doc(db, 'posts', post.id), {
        supports: isSupported ? arrayRemove(user.uid) : arrayUnion(user.uid)
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `posts/${post.id}`);
    }
  };

  const handleStartDirectChat = async (otherUserId: string, otherUserName: string, otherUserAvatar: string) => {
    if (!user || user.uid === otherUserId) return;
    
    // Check if chat already exists
    const existingChat = directChats.find(c => c.members.includes(otherUserId));
    if (existingChat) {
      setSelectedGroup(existingChat);
      setActiveTab('messages');
      return;
    }

    // Create new direct chat
    try {
      const docRef = await addDoc(collection(db, 'chat_groups'), {
        name: `Chat with ${otherUserName}`,
        description: 'Direct message',
        category: 'direct',
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        members: [user.uid, otherUserId],
        isPublic: false,
        participantDetails: {
          [user.uid]: { name: userNickname || user?.displayName || 'Anonymous', avatar: userAvatar || user?.photoURL || '' },
          [otherUserId]: { name: otherUserName, avatar: otherUserAvatar }
        }
      });
      
      const newChat = {
        id: docRef.id,
        name: `Chat with ${otherUserName}`,
        description: 'Direct message',
        category: 'direct',
        createdBy: user.uid,
        createdAt: new Date(),
        updatedAt: new Date(),
        members: [user.uid, otherUserId],
        isPublic: false,
        participantDetails: {
          [user.uid]: { name: userNickname || user?.displayName || 'Anonymous', avatar: userAvatar || user?.photoURL || '' },
          [otherUserId]: { name: otherUserName, avatar: otherUserAvatar }
        }
      } as ChatGroup;
      
      setSelectedGroup(newChat);
      setActiveTab('messages');
    } catch (error) {
      console.error("Error starting direct chat", error);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedGroup || (!newMessage.trim() && !image)) return;
    
    const msgText = newMessage.trim();
    const msgImage = image;
    setNewMessage('');
    setImage(null);
    
    try {
      await addDoc(collection(db, 'chat_groups', selectedGroup.id, 'messages'), {
        authorId: user.uid,
        authorName: userNickname || user.displayName || 'Anonymous',
        authorPhoto: userAvatar || user.photoURL || '',
        text: msgText,
        imageUrl: msgImage || '',
        createdAt: serverTimestamp()
      });
      
      await updateDoc(doc(db, 'chat_groups', selectedGroup.id), {
        lastMessage: msgText || 'Hình ảnh đính kèm',
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `chat_groups/${selectedGroup.id}/messages`);
    }
  };

  if (selectedGroup) {
    const isDirect = selectedGroup.category === 'direct';
    const otherUserId = isDirect ? (selectedGroup.members.find(id => id !== user?.uid) || user?.uid) : null;
    const otherUser = isDirect && otherUserId ? selectedGroup.participantDetails?.[otherUserId] : null;
    const displayName = isDirect ? (otherUser?.name || 'Người dùng') : selectedGroup.name;
    const displayAvatar = isDirect ? (otherUser?.avatar || `https://ui-avatars.com/api/?name=${displayName}`) : null;

    return (
      <div className="flex flex-col h-full bg-[#F2F2F7] relative">
        <div className="p-4 bg-white/90 backdrop-blur-xl border-b border-gray-200 z-10 sticky top-0 flex items-center justify-between">
          <button onClick={() => { setSelectedGroup(null); setImage(null); }} className="p-2 -ml-2 text-gray-500 hover:bg-gray-100 rounded-full transition-colors">
            <ChevronLeft size={24} />
          </button>
          <div className="flex-1 flex flex-col items-center justify-center">
            {isDirect && displayAvatar && (
              <img src={displayAvatar} className="w-8 h-8 rounded-full mb-1 object-cover" />
            )}
            <h1 className="text-[17px] font-semibold text-black leading-tight">{displayName}</h1>
            {!isDirect && <p className="text-[13px] text-gray-500">{selectedGroup.members?.length || 1} thành viên</p>}
          </div>
          <div className="w-10"></div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.map((msg, idx) => {
            const isMe = msg.authorId === user?.uid;
            return (
              <div key={msg.id || idx} className={`flex gap-2 max-w-[85%] ${isMe ? 'ml-auto flex-row-reverse' : ''}`}>
                {!isMe && (
                  <img 
                    src={msg.authorPhoto || `https://ui-avatars.com/api/?name=${msg.authorName}`} 
                    alt={msg.authorName} 
                    className="w-8 h-8 rounded-full object-cover mt-auto flex-shrink-0"
                  />
                )}
                <div className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                  {!isMe && <span className="text-[11px] text-gray-500 ml-1 mb-1">{msg.authorName}</span>}
                  <div className={`p-3 rounded-[18px] ${isMe ? 'bg-[#007AFF] text-white rounded-br-sm' : 'bg-white text-black shadow-sm rounded-bl-sm'}`}>
                    {msg.imageUrl && (
                      <img src={msg.imageUrl} alt="Attached" className="max-w-full h-auto rounded-xl mb-2 object-cover" />
                    )}
                    {msg.text && <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{msg.text}</p>}
                  </div>
                </div>
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>

        <div className="p-3 bg-white border-t border-gray-200 pb-safe">
          {image && (
            <div className="mb-3 relative inline-block">
              <img src={image} alt="Preview" className="h-20 rounded-xl object-cover shadow-sm" />
              <button onClick={() => setImage(null)} className="absolute -top-2 -right-2 bg-black/70 text-white p-1 rounded-full shadow-lg">
                <X size={14} />
              </button>
            </div>
          )}
          <form onSubmit={handleSendMessage} className="flex gap-2 items-end max-w-4xl mx-auto w-full">
            <input type="file" accept="image/*" className="hidden" ref={fileInputRef} onChange={handleImageUpload} />
            <button type="button" onClick={() => fileInputRef.current?.click()} className="p-2.5 text-gray-500 hover:text-[#007AFF] rounded-full transition-colors mb-0.5">
              <ImageIcon size={22} />
            </button>
            <textarea
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendMessage(e); } }}
              placeholder="Nhắn tin..."
              className="flex-1 max-h-32 min-h-[40px] py-2.5 px-4 bg-gray-100 border-none rounded-[20px] focus:ring-2 focus:ring-[#007AFF]/20 outline-none transition-all resize-none text-[15px]"
              rows={1}
            />
            <button type="submit" disabled={!newMessage.trim() && !image} className="w-10 h-10 bg-[#007AFF] text-white rounded-full flex items-center justify-center flex-shrink-0 disabled:opacity-50 hover:opacity-90 transition-opacity mb-0.5">
              <Send size={18} className="ml-0.5" />
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-background relative">
      <input type="file" accept="image/*" className="hidden" ref={fileInputRef} onChange={handleImageUpload} />
      
      <main className="flex-1 overflow-y-auto px-4 pt-4 pb-24 max-w-4xl mx-auto w-full">
        {/* Tab Navigation System */}
        <div className="flex justify-center mb-8">
          <div className="glass-panel p-1.5 rounded-full flex gap-1 liquid-shadow border border-white/40 dark:border-white/10">
            <button 
              onClick={() => setActiveTab('forum')}
              className={`px-6 py-2 rounded-full text-sm font-bold tracking-wide transition-all ${activeTab === 'forum' ? 'bg-primary text-white' : 'text-on-surface-variant hover:bg-surface-container-high'}`}
            >
              Diễn đàn
            </button>
            <button 
              onClick={() => setActiveTab('groups')}
              className={`px-6 py-2 rounded-full text-sm font-bold tracking-wide transition-all ${activeTab === 'groups' ? 'bg-primary text-white' : 'text-on-surface-variant hover:bg-surface-container-high'}`}
            >
              Nhóm
            </button>
            <button 
              onClick={() => setActiveTab('events')}
              className={`px-6 py-2 rounded-full text-sm font-bold tracking-wide transition-all ${activeTab === 'events' ? 'bg-primary text-white' : 'text-on-surface-variant hover:bg-surface-container-high'}`}
            >
              Sự kiện
            </button>
            <button 
              onClick={() => setActiveTab('messages')}
              className={`px-6 py-2 rounded-full text-sm font-bold tracking-wide transition-all ${activeTab === 'messages' ? 'bg-primary text-white' : 'text-on-surface-variant hover:bg-surface-container-high'}`}
            >
              Tin nhắn
            </button>
          </div>
        </div>

        {activeTab === 'forum' && (
          <div className="space-y-6">
            {/* Post Creation Card */}
            <section className="surface-container-lowest glass-panel p-6 rounded-lg liquid-shadow border border-white/60 dark:border-white/10 mb-10">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-full overflow-hidden shrink-0 border-2 border-primary-container">
                  <img src={userAvatar || user?.photoURL || `https://ui-avatars.com/api/?name=${user?.displayName}`} className="w-full h-full object-cover" />
                </div>
                <div className="flex-1 cursor-pointer" onClick={() => setIsCreatingPost(true)}>
                  <div className="relative">
                    <div className="w-full bg-transparent border-none text-lg font-medium text-outline-variant py-2">
                      Chia sẻ câu chuyện hoặc tìm sự giúp đỡ...
                    </div>
                  </div>
                  <div className="flex justify-between items-center mt-4 pt-4 border-t border-outline-variant/10">
                    <div className="flex gap-2">
                      <button className="p-2 hover:bg-primary-container/10 rounded-full text-primary transition-all flex items-center gap-1">
                        <span className="material-symbols-outlined text-xl">image</span>
                        <span className="text-xs font-bold uppercase tracking-wider">Photo</span>
                      </button>
                    </div>
                    <button className="bg-gradient-to-br from-primary to-primary-container text-white px-8 py-2.5 rounded-full font-bold shadow-lg shadow-primary/20 active:scale-95 transition-all">
                      Post
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Posts */}
            <div className="flex gap-2 overflow-x-auto pb-2 no-scrollbar mb-4">
              <button
                onClick={() => setActiveForumFilter('all')}
                className={`px-4 py-1.5 rounded-full text-sm font-bold whitespace-nowrap transition-all ${activeForumFilter === 'all' ? 'bg-primary text-white' : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'}`}
              >
                Tất cả
              </button>
              {CATEGORIES.map(cat => (
                <button
                  key={cat.id}
                  onClick={() => setActiveForumFilter(cat.id)}
                  className={`px-4 py-1.5 rounded-full text-sm font-bold whitespace-nowrap transition-all ${activeForumFilter === cat.id ? 'bg-primary text-white' : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'}`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
              {posts.filter(post => activeForumFilter === 'all' || post.category === activeForumFilter).map(post => {
                const category = CATEGORIES.find(c => c.id === post.category) || CATEGORIES[3];
                return (
                  <div key={post.id} className="md:col-span-12 surface-container-lowest glass-panel p-6 rounded-lg liquid-shadow border border-white/60 dark:border-white/10">
                    <div className="flex items-center justify-between mb-6">
                      <div className="flex items-center gap-3">
                        <img src={post.authorPhoto || `https://ui-avatars.com/api/?name=${post.authorName}`} className="w-10 h-10 rounded-full object-cover" />
                        <div>
                          <p className="text-sm font-bold text-on-background">{post.authorName}</p>
                          <p className="text-[10px] uppercase tracking-wider text-outline-variant">{category.label} • {post.createdAt?.toDate?.().toLocaleString('vi-VN') || 'Vừa xong'}</p>
                        </div>
                      </div>
                      <div className="relative">
                        <button 
                          onClick={() => setActivePostMenu(activePostMenu === post.id ? null : post.id)}
                          className="material-symbols-outlined text-outline-variant hover:text-primary"
                        >
                          more_horiz
                        </button>
                        {activePostMenu === post.id && (
                          <div className="absolute right-0 mt-2 w-48 bg-surface-container-lowest rounded-lg shadow-lg border border-outline-variant/20 z-10 py-1">
                            {post.authorId === user?.uid ? (
                              <button 
                                onClick={() => {
                                  setDeleteTarget({ type: 'post', id: post.id });
                                  setActivePostMenu(null);
                                }}
                                className="w-full text-left px-4 py-2 text-sm text-error hover:bg-error-container/10 transition-colors flex items-center gap-2"
                              >
                                <span className="material-symbols-outlined text-[18px]">delete</span>
                                Xóa bài viết
                              </button>
                            ) : (
                              <button 
                                onClick={() => {
                                  setReportingPostId(post.id);
                                  setActivePostMenu(null);
                                }}
                                className="w-full text-left px-4 py-2 text-sm text-error hover:bg-error-container/10 transition-colors flex items-center gap-2"
                              >
                                <span className="material-symbols-outlined text-[18px]">flag</span>
                                Báo cáo bài viết
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                    <p className="text-on-surface-variant font-body leading-relaxed mb-6 whitespace-pre-wrap">{post.content}</p>
                    {post.imageUrl && (
                      <div className="mb-6">
                        <img src={post.imageUrl} className="rounded-lg w-full max-h-96 object-cover" />
                      </div>
                    )}
                    <div className="flex items-center gap-6 pt-4 border-t border-outline-variant/10">
                      <button 
                        onClick={() => handleToggleSupport(post)}
                        className={`flex items-center gap-2 transition-colors ${post.supports?.includes(user?.uid) ? 'text-primary' : 'text-on-surface-variant hover:text-primary'}`}
                      >
                        <span className="material-symbols-outlined text-xl" style={{ fontVariationSettings: post.supports?.includes(user?.uid) ? "'FILL' 1" : "'FILL' 0" }}>favorite</span>
                        <span className="text-sm font-bold">{post.supports?.length || 0}</span>
                      </button>
                      <button onClick={() => setSelectedPost(post)} className="flex items-center gap-2 text-on-surface-variant hover:text-primary transition-colors">
                        <span className="material-symbols-outlined text-xl">chat_bubble</span>
                        <span className="text-sm font-bold">{post.commentCount || 0}</span>
                      </button>
                      {post.authorId !== user?.uid && (
                        <button onClick={() => handleStartDirectChat(post.authorId, post.authorName, post.authorPhoto)} className="flex items-center gap-2 text-on-surface-variant hover:text-primary transition-colors ml-auto">
                          <span className="material-symbols-outlined text-xl">chat</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'groups' && (
          <div className="space-y-6">
            <div className="flex justify-between items-center">
              <h2 className="text-xl font-bold text-on-background font-headline">Nhóm thảo luận</h2>
              <button onClick={() => setIsCreatingGroup(true)} className="text-primary text-sm font-bold flex items-center gap-1 hover:bg-primary/10 px-3 py-1.5 rounded-full transition-colors">
                <span className="material-symbols-outlined text-lg">add</span> Tạo nhóm
              </button>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {groups.map(group => {
                const category = CATEGORIES.find(c => c.id === group.category) || CATEGORIES[3];
                const isMember = group.members?.includes(user?.uid || '');
                return (
                  <div key={group.id} className="surface-container-lowest glass-panel p-6 rounded-lg liquid-shadow border border-white/60 dark:border-white/10 flex flex-col gap-4">
                    <div className="flex items-start gap-4">
                      <div className={`w-12 h-12 rounded-full flex items-center justify-center text-white font-bold text-xl shrink-0 ${category.color}`}>
                        {group.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1">
                        <h3 className="text-base font-bold text-on-background mb-1 line-clamp-1">{group.name}</h3>
                        <p className="text-on-surface-variant text-sm line-clamp-2 mb-2">{group.description}</p>
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant uppercase tracking-wider`}>
                            {category.label}
                          </span>
                          <span className="text-[11px] text-outline-variant flex items-center gap-1 font-bold">
                            <span className="material-symbols-outlined text-[14px]">group</span> {group.members?.length || 1}
                          </span>
                        </div>
                      </div>
                    </div>
                    {isMember ? (
                      <button onClick={() => setSelectedGroup(group)} className="w-full py-2.5 rounded-full bg-surface-container-high text-on-surface font-bold text-sm hover:bg-surface-container-highest transition-colors">
                        Vào nhóm
                      </button>
                    ) : (
                      <button onClick={() => handleJoinGroup(group)} className="w-full py-2.5 rounded-full bg-primary text-white font-bold text-sm hover:bg-primary-dim transition-colors shadow-md shadow-primary/20">
                        Tham gia
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'events' && (
          <div className="space-y-6">
            <div className="bg-primary p-6 rounded-lg liquid-shadow relative overflow-hidden group mb-6">
              <div className="relative z-10 text-white">
                <h3 className="text-xl font-bold tracking-tight mb-2">Lịch sự kiện cộng đồng</h3>
                <p className="text-white/70 text-sm mb-4">Tham gia các buổi gặp mặt, hội thảo và hoạt động dành riêng cho bạn.</p>
              </div>
              <div className="absolute -right-4 -bottom-4 opacity-10 group-hover:rotate-12 transition-transform duration-500">
                <span className="material-symbols-outlined text-[120px]">event</span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {MOCK_EVENTS.map(event => {
                const category = CATEGORIES.find(c => c.id === event.category) || CATEGORIES[3];
                return (
                  <div key={event.id} className="surface-container-lowest glass-panel p-6 rounded-lg liquid-shadow border border-white/60 dark:border-white/10 flex gap-4">
                    <div className="flex flex-col items-center justify-center w-16 h-16 bg-surface-container-low rounded-xl border border-surface-container-high shrink-0">
                      <span className="text-error text-[11px] font-bold uppercase">{event.date.split('/')[1]}</span>
                      <span className="text-on-background text-[22px] font-bold leading-none mt-0.5">{event.date.split('/')[0]}</span>
                    </div>
                    <div className="flex-1">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full text-white mb-2 inline-block ${category.color}`}>
                        {category.label}
                      </span>
                      <h4 className="text-base font-bold text-on-background mb-2 leading-tight">{event.title}</h4>
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center gap-2 text-sm text-on-surface-variant">
                          <span className="material-symbols-outlined text-[16px]">schedule</span> {event.time}
                        </div>
                        <div className="flex items-center gap-2 text-sm text-on-surface-variant">
                          <span className="material-symbols-outlined text-[16px]">location_on</span> {event.location}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'messages' && (
          <div className="space-y-4">
            {directChats.length === 0 ? (
              <div className="text-center py-16 text-outline-variant">
                <span className="material-symbols-outlined text-4xl mb-2">forum</span>
                <p>Chưa có tin nhắn nào. Hãy bắt đầu trò chuyện với mọi người từ diễn đàn!</p>
              </div>
            ) : (
              directChats.map(chat => {
                const otherUserId = chat.members.find(id => id !== user?.uid) || user?.uid;
                const otherUser = chat.participantDetails?.[otherUserId || ''] || { name: 'Người dùng', avatar: '' };
                
                return (
                  <div key={chat.id} onClick={() => setSelectedGroup(chat)} className="surface-container-lowest glass-panel p-4 rounded-lg liquid-shadow border border-white/60 dark:border-white/10 flex items-center gap-4 cursor-pointer hover:bg-surface-container-lowest/80 transition-colors">
                    <img src={otherUser.avatar || `https://ui-avatars.com/api/?name=${otherUser.name}`} className="w-12 h-12 rounded-full bg-surface-container-low object-cover" />
                    <div className="flex-1">
                      <div className="flex justify-between items-center mb-1">
                        <h4 className="text-base font-bold text-on-background">{otherUser.name}</h4>
                        <span className="text-xs text-outline-variant font-medium">
                          {chat.updatedAt?.toDate?.().toLocaleDateString('vi-VN') || chat.createdAt?.toDate?.().toLocaleDateString('vi-VN') || ''}
                        </span>
                      </div>
                      <p className="text-sm text-on-surface-variant line-clamp-1">
                        {chat.lastMessage || 'Chưa có tin nhắn'}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </main>

      {/* Create Post Modal */}
      {isCreatingPost && (
        <div className="absolute inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-[24px] p-6 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-[18px] font-bold text-black">Tạo bài viết</h3>
              <button onClick={() => { setIsCreatingPost(false); setImage(null); }} className="text-gray-400 hover:text-black bg-gray-100 rounded-full p-1.5 transition-colors">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleCreatePost} className="space-y-4">
              <div>
                <label className="block text-[13px] font-semibold text-gray-600 mb-2">Chủ đề / Cộng đồng</label>
                <div className="flex flex-wrap gap-2">
                  {CATEGORIES.map(cat => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setPostCategory(cat.id)}
                      className={`px-3 py-1.5 rounded-full text-[13px] font-medium transition-colors ${postCategory === cat.id ? `${cat.color} text-white` : 'bg-gray-100 text-gray-600'}`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>
              <textarea 
                value={newPostContent}
                onChange={(e) => setNewPostContent(e.target.value)}
                placeholder="Bạn muốn chia sẻ điều gì?"
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:border-[#007AFF] outline-none transition-all resize-none text-[15px]"
                rows={4}
              />
              {image && (
                <div className="relative inline-block">
                  <img src={image} alt="Preview" className="h-24 rounded-xl object-cover" />
                  <button type="button" onClick={() => setImage(null)} className="absolute -top-2 -right-2 bg-black/70 text-white p-1 rounded-full shadow-lg">
                    <X size={14} />
                  </button>
                </div>
              )}
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => fileInputRef.current?.click()} className="p-3 bg-gray-100 text-gray-600 rounded-xl hover:bg-gray-200 transition-colors">
                  <ImageIcon size={20} />
                </button>
                <button 
                  type="submit"
                  disabled={loading || (!newPostContent.trim() && !image)}
                  className="flex-1 bg-[#007AFF] text-white py-3 rounded-xl font-bold disabled:opacity-50 transition-opacity"
                >
                  {loading ? <Loader2 size={20} className="animate-spin mx-auto" /> : 'Đăng bài'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Post Detail Modal */}
      {selectedPost && (
        <div className="absolute inset-0 bg-[#F2F2F7] z-[60] flex flex-col animate-in slide-in-from-bottom duration-300">
          <div className="p-4 bg-white border-b border-gray-200 flex items-center justify-between sticky top-0">
            <button onClick={() => setSelectedPost(null)} className="p-2 -ml-2 text-gray-500 hover:bg-gray-100 rounded-full transition-colors">
              <ChevronLeft size={24} />
            </button>
            <h3 className="font-bold text-black text-[17px]">Bình luận</h3>
            <div className="w-10"></div>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            <div className="bg-white p-4 rounded-[20px] shadow-sm">
              <div className="flex items-center gap-3 mb-3">
                <img src={selectedPost.authorPhoto} className="w-10 h-10 rounded-full object-cover" />
                <span className="font-bold text-[15px] text-black">{selectedPost.authorName}</span>
              </div>
              <p className="text-[15px] text-black leading-relaxed">{selectedPost.content}</p>
              {selectedPost.imageUrl && <img src={selectedPost.imageUrl} className="mt-3 rounded-xl w-full object-cover max-h-64" />}
            </div>
            
            <div className="space-y-4">
              {postComments.map(comment => (
                <div key={comment.id} className="flex gap-3 group">
                  <img src={comment.authorPhoto || `https://ui-avatars.com/api/?name=${comment.authorName}`} className="w-8 h-8 rounded-full object-cover shrink-0 mt-1" />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <div className="bg-white p-3 rounded-[16px] rounded-tl-sm shadow-sm inline-block">
                        <p className="font-bold text-[13px] text-black mb-0.5">{comment.authorName}</p>
                        <p className="text-[14px] text-gray-800">{comment.text}</p>
                      </div>
                      {comment.authorId === user?.uid && (
                        <button 
                          onClick={() => setDeleteTarget({ type: 'comment', id: comment.id, parentId: selectedPost.id })}
                          className="text-gray-400 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity p-1"
                          title="Xóa bình luận"
                        >
                          <span className="material-symbols-outlined text-[18px]">delete</span>
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-gray-400 mt-1 ml-1">{comment.createdAt?.toDate?.().toLocaleString('vi-VN') || 'Vừa xong'}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="p-3 bg-white border-t border-gray-200 pb-safe">
            <form onSubmit={handleAddPostComment} className="flex gap-2 max-w-4xl mx-auto w-full">
              <input 
                type="text"
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                placeholder="Viết bình luận..."
                className="flex-1 bg-gray-100 border-none rounded-full px-4 py-2.5 text-[15px] outline-none focus:ring-2 focus:ring-[#007AFF]/20 transition-all"
              />
              <button type="submit" disabled={!newMessage.trim()} className="w-10 h-10 bg-[#007AFF] text-white rounded-full flex items-center justify-center disabled:opacity-50 hover:opacity-90 transition-opacity">
                <Send size={18} className="ml-0.5" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Create Group Modal */}
      {isCreatingGroup && (
        <div className="absolute inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-[24px] p-6 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-[18px] font-bold text-black">Tạo nhóm mới</h3>
              <button onClick={() => setIsCreatingGroup(false)} className="text-gray-400 hover:text-black bg-gray-100 rounded-full p-1.5 transition-colors">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleCreateGroup} className="space-y-4">
              <div>
                <label className="block text-[13px] font-semibold text-gray-600 mb-1">Tên nhóm</label>
                <input 
                  type="text" 
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="VD: Hội chị em thích nấu ăn"
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:border-[#007AFF] outline-none transition-all text-[15px]"
                  required
                />
              </div>
              <div>
                <label className="block text-[13px] font-semibold text-gray-600 mb-1">Mô tả</label>
                <textarea 
                  value={newGroupDesc}
                  onChange={(e) => setNewGroupDesc(e.target.value)}
                  placeholder="Nhóm này dành cho ai, mục đích gì?"
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:border-[#007AFF] outline-none transition-all resize-none text-[15px]"
                  rows={2}
                />
              </div>
              <div>
                <label className="block text-[13px] font-semibold text-gray-600 mb-2">Cộng đồng</label>
                <div className="flex flex-wrap gap-2">
                  {CATEGORIES.map(cat => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setNewGroupCategory(cat.id)}
                      className={`px-3 py-1.5 rounded-full text-[13px] font-medium transition-colors ${newGroupCategory === cat.id ? `${cat.color} text-white` : 'bg-gray-100 text-gray-600'}`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>
              <button 
                type="submit"
                disabled={loading || !newGroupName.trim()}
                className="w-full bg-[#007AFF] text-white py-3 rounded-xl font-bold disabled:opacity-50 transition-opacity flex items-center justify-center gap-2 mt-2"
              >
                {loading ? <Loader2 size={20} className="animate-spin" /> : 'Tạo nhóm'}
              </button>
            </form>
          </div>
        </div>
      )}
      {/* Report Confirmation Dialog */}
      {reportingPostId && (
        <div className="absolute inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-surface-container-lowest rounded-2xl w-full max-w-sm flex flex-col shadow-2xl overflow-hidden relative">
            <div className="p-6 text-center">
              <div className="w-16 h-16 bg-error-container/20 text-error rounded-full flex items-center justify-center mx-auto mb-4">
                <span className="material-symbols-outlined text-3xl">flag</span>
              </div>
              <h2 className="text-xl font-bold text-on-surface mb-2">Báo cáo bài viết này?</h2>
              <p className="text-on-surface-variant text-sm mb-6">
                Bạn có chắc chắn muốn báo cáo bài viết này không? Quản trị viên sẽ xem xét và xử lý nếu bài viết vi phạm tiêu chuẩn cộng đồng.
              </p>
              <div className="flex gap-3">
                <button 
                  onClick={() => setReportingPostId(null)}
                  disabled={isReporting}
                  className="flex-1 py-3 bg-surface-container text-on-surface font-semibold rounded-xl hover:bg-surface-container-high transition-colors"
                >
                  Hủy
                </button>
                <button 
                  onClick={handleReportPost}
                  disabled={isReporting}
                  className="flex-1 py-3 bg-error text-on-error font-semibold rounded-xl hover:bg-error/90 transition-colors flex items-center justify-center gap-2"
                >
                  {isReporting ? <Loader2 size={18} className="animate-spin" /> : 'Báo cáo'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={!!deleteTarget}
        title={deleteTarget?.type === 'post' ? 'Xóa bài viết' : 'Xóa bình luận'}
        message={deleteTarget?.type === 'post' ? 'Bạn có chắc chắn muốn xóa bài viết này?' : 'Bạn có chắc chắn muốn xóa bình luận này?'}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            if (deleteTarget.type === 'post') {
              await deleteDoc(doc(db, 'posts', deleteTarget.id));
            } else if (deleteTarget.type === 'comment' && deleteTarget.parentId) {
              await deleteDoc(doc(db, `posts/${deleteTarget.parentId}/comments`, deleteTarget.id));
            }
          } catch (error) {
            handleFirestoreError(error, OperationType.DELETE, deleteTarget.type === 'post' ? `posts/${deleteTarget.id}` : `posts/${deleteTarget.parentId}/comments/${deleteTarget.id}`);
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
