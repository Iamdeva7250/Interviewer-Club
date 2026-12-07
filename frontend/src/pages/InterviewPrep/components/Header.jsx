import React, { useContext, useState, useRef, useEffect } from 'react';
import { UserContext } from '../../../context/UserContext';
import { useNavigate, useLocation } from 'react-router-dom';
import { LogOut, UserCircle2, Bot, Settings, User, ShieldAlert, Shield, Bell, ChevronDown, Code, Moon, Sun, FileQuestion, // Added
  Camera, Edit3, BookOpen, Library, LayoutGrid } from 'lucide-react';
import { AILoaderIcon as Loader2 } from '@/components/ui/Loader';;
import { motion, AnimatePresence } from 'framer-motion';
import axios from '../../../utils/axiosInstance';
import { API } from '../../../utils/apiPaths';

const Header = ({ onLoginClick }) => {
  const { user, setUser, logout } = useContext(UserContext);
  const [showDropdown, setShowDropdown] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [darkMode, setDarkMode] = useState(() => {
    return localStorage.getItem('interviewPrepTheme') === 'dark';
  });
  const dropdownRef = useRef(null);
  const notifDropdownRef = useRef(null);
  const navigate = useNavigate();

  const handleLogout = () => {
    setShowDropdown(false);
    setShowMobileMenu(false);
    logout(navigate);
  };

  const handleProfileClick = () => {
    navigate('/profile');
    setShowDropdown(false);
    setShowMobileMenu(false);
  };

  const handleSettingsClick = () => {
    navigate('/settings');
    setShowDropdown(false);
    setShowMobileMenu(false);
  };

  // Apply dark mode
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('interviewPrepTheme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('interviewPrepTheme', 'light');
    }
  }, [darkMode]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setShowDropdown(false);
      }
      if (notifDropdownRef.current && !notifDropdownRef.current.contains(e.target)) {
        setShowNotifDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const [notifications, setNotifications] = useState([]);
  const [loadingNotifications, setLoadingNotifications] = useState(false);
  const [showNotifDropdown, setShowNotifDropdown] = useState(false);

  const fetchNotificationCount = async () => {
    if (!user?._id && !user?.email) return;
    try {
      const userId = user._id || user.email;
      const response = await axios.get(API.NOTIFICATIONS.GET_ALL(userId), {
        params: { unreadOnly: true }
      });
      if (response.data.success) {
        setUnreadCount(response.data.unreadCount || 0);
      }
    } catch (error) {
      console.error('Failed to fetch notification count:', error);
    }
  };

  // Fetch notification count & list
  useEffect(() => {
    if (user?._id || user?.email) {
      fetchNotificationCount();
      const interval = setInterval(fetchNotificationCount, 30000);
      return () => clearInterval(interval);
    }
  }, [user?._id, user?.email]);

  // Fetch full list when dropdown opens
  useEffect(() => {
    if (showNotifDropdown && user && (user._id || user.email)) {
      setLoadingNotifications(true);
      const userId = user._id || user.email;
      axios.get(API.NOTIFICATIONS.GET_ALL(userId), { params: { limit: 10 } })
        .then(res => {
          setNotifications(res.data.notifications || []);
          setLoadingNotifications(false);
          // Update unread count based on actual fetched data if valid
          if (res.data.unreadCount !== undefined) setUnreadCount(res.data.unreadCount);
        })
        .catch(err => {
          console.error(err);
          setLoadingNotifications(false);
        });
    }
  }, [showNotifDropdown, user]);

  const formatJoinDate = (dateString) => {
    if (!dateString) return 'Recently joined';
    return `Joined ${new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      year: 'numeric'
    })}`;
  };

  const location = useLocation();

  const isActive = (path) => {
    return location.pathname === path ? 'text-[rgb(var(--accent))] font-bold' : 'text-[rgb(var(--text-secondary))] hover:text-[rgb(var(--text-primary))]';
  };

  return (
    <header className="relative bg-[rgb(var(--bg-elevated))] border-b border-[rgb(var(--border))] shadow-sm z-50">
      {/* Main Header */}
      <div className="px-4 py-3 sm:py-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-2 sm:gap-3 lg:gap-4 xl:gap-6">
          {/* Enhanced Logo Section */}
          <motion.div
            className="flex flex-shrink-0 items-center gap-2 cursor-pointer group"
            onClick={() => navigate('/')}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <div className="relative">
              <Bot className="w-7 h-7 sm:w-9 sm:h-9 text-[rgb(var(--accent))] drop-shadow-lg transform group-hover:rotate-12 transition-transform duration-300" />
              <div className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-[rgb(var(--accent))] rounded-full"></div>
            </div>
            <div className="hidden sm:block">
              <h1 className="text-2xl lg:text-3xl font-bold text-[rgb(var(--text-primary))] tracking-wide">
                Interviewer <span className="text-[rgb(var(--accent))]">Club</span>
              </h1>
              <p className="text-xs text-[rgb(var(--text-muted))] -mt-1">Smart Interview Prep</p>
            </div>
            <div className="block sm:hidden">
              <h1 className="text-lg font-bold text-[rgb(var(--text-primary))]">
                Interviewer <span className="text-[rgb(var(--accent))]">Club</span>
              </h1>
            </div>
          </motion.div>

          {/* Spacer */}
          <div className="flex-1" />

          {/* User Section */}
          <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3 xl:gap-4">
            {/* Explore Hub Button */}
            <motion.button
              onClick={() => user ? navigate('/explore') : onLoginClick?.()}
              className={`flex items-center justify-center gap-2 px-3 py-2 sm:px-4 sm:py-2.5 rounded-full transition-all duration-300 font-semibold shadow-sm border ${
                location.pathname === '/explore' 
                  ? 'bg-[rgb(var(--accent))] text-white border-[rgb(var(--accent))] shadow-[rgb(var(--accent))]/20' 
                  : 'bg-[rgb(var(--bg-card))] text-[rgb(var(--text-primary))] hover:text-[rgb(var(--accent))] hover:border-[rgb(var(--accent))]/30 border-[rgb(var(--border-subtle))]'
              }`}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              title="Explore Features"
            >
              <LayoutGrid className="w-5 h-5" />
              <span className="hidden md:inline">Explore</span>
            </motion.button>
            {/* Notification Bell */}
            {user && (
              <div className="relative" ref={notifDropdownRef}>
                <motion.button
                  className={`p-2 rounded-full hover:bg-[rgb(var(--bg-elevated-alt))] transition-colors relative ${unreadCount > 0 ? 'animate-notification-blink' : ''}`}
                  onClick={() => setShowNotifDropdown(!showNotifDropdown)}
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.9 }}
                >
                  <Bell className={`w-5 h-5 ${unreadCount > 0 ? 'text-[rgb(var(--accent))]' : 'text-[rgb(var(--text-secondary))]'}`} />
                  {unreadCount > 0 && (
                    <span className={`absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full border-2 border-[rgb(var(--bg-elevated))] animate-pulse`}></span>
                  )}
                </motion.button>

                <AnimatePresence>
                  {showNotifDropdown && (
                    <motion.div
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.95 }}
                      className="fixed left-4 right-4 top-20 w-auto sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96 bg-[rgb(var(--bg-elevated))] rounded-2xl shadow-xl border border-[rgb(var(--border))] overflow-hidden z-[100]"
                    >
                      <div className="p-4 border-b border-[rgb(var(--border))] flex justify-between items-center">
                        <h3 className="font-semibold text-[rgb(var(--text-primary))]">Notifications</h3>
                        {unreadCount > 0 && (
                          <button
                            onClick={async () => {
                              try {
                                setUnreadCount(0);
                                setNotifications(prev => prev.map(n => ({ ...n, isRead: true, read: true })));
                                await axios.patch(API.NOTIFICATIONS.MARK_READ, { userId: user._id, markAll: true });
                                await fetchNotificationCount();
                              } catch (e) {
                                console.error("Failed to mark all read", e);
                                await fetchNotificationCount();
                              }
                            }}
                            className="text-xs text-[rgb(var(--accent))] hover:underline"
                          >
                            Mark all read
                          </button>
                        )}
                      </div>
                      <div className="max-h-[60vh] overflow-y-auto">
                        {loadingNotifications ? (
                          <div className="p-8 text-center"><Loader2 className="w-6 h-6 animate-spin mx-auto text-[rgb(var(--text-muted))]" /></div>
                        ) : notifications.length === 0 ? (
                          <div className="p-8 text-center text-[rgb(var(--text-muted))]">
                            <Bell className="w-8 h-8 mx-auto mb-2 opacity-20" />
                            <p className="text-sm">No notifications yet</p>
                          </div>
                        ) : (
                          notifications.map(notif => (
                            <div key={notif._id} className={`p-4 border-b border-[rgb(var(--border))] hover:bg-[rgb(var(--bg-elevated-alt))] transition-colors ${!notif.isRead && !notif.read ? 'bg-[rgb(var(--accent))]/5' : ''}`}>
                              <div className="flex gap-3">
                                <div className={`mt-1 w-2 h-2 rounded-full shrink-0 ${!notif.isRead && !notif.read ? 'bg-[rgb(var(--accent))]' : 'bg-transparent'}`} />
                                <div className="flex-1">
                                  <h4 className="text-sm font-medium text-[rgb(var(--text-primary))]">{notif.title}</h4>
                                  <p className="text-xs text-[rgb(var(--text-secondary))] mt-1">{notif.message}</p>
                                  <div className="flex items-center justify-between mt-2">
                                    <p className="text-[10px] text-[rgb(var(--text-muted))]">{new Date(notif.createdAt).toLocaleDateString()}</p>
                                    <div className="flex gap-2">
                                      {!notif.isRead && !notif.read && (
                                        <button
                                          onClick={async (e) => {
                                            e.stopPropagation();
                                            try {
                                              await axios.patch(API.NOTIFICATIONS.MARK_READ, {
                                                notificationIds: [notif._id],
                                                userId: user._id
                                              });
                                              setNotifications(prev => prev.map(n => n._id === notif._id ? { ...n, isRead: true, read: true } : n));
                                              await fetchNotificationCount();
                                            } catch (err) {
                                              console.error('Failed to mark as read', err);
                                            }
                                          }}
                                          className="text-[10px] text-[rgb(var(--accent))] hover:underline"
                                          title="Mark as read"
                                        >
                                          Mark read
                                        </button>
                                      )}
                                      <button
                                        onClick={async (e) => {
                                          e.stopPropagation();
                                          try {
                                            await axios.delete(API.NOTIFICATIONS.DELETE, {
                                              data: { notificationIds: [notif._id] }
                                            });
                                            setNotifications(prev => prev.filter(n => n._id !== notif._id));
                                            await fetchNotificationCount();
                                          } catch (err) {
                                            console.error('Failed to delete', err);
                                          }
                                        }}
                                        className="text-[10px] text-red-500 hover:underline"
                                        title="Delete"
                                      >
                                        Delete
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                      <div className="p-2 border-t border-[rgb(var(--border))] text-center">
                        <button onClick={() => navigate('/notifications')} className="text-xs text-[rgb(var(--text-secondary))] hover:text-[rgb(var(--accent))]">
                          View all notifications
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {user ? (
              <div className="relative" ref={dropdownRef}>
                {/* Desktop User Menu */}
                <motion.div
                  className="hidden sm:flex items-center gap-3 cursor-pointer bg-[rgb(var(--bg-card))] px-4 py-2 rounded-full shadow-md border border-[rgb(var(--border))] hover:shadow-lg transition-all"
                  onClick={() => setShowDropdown((prev) => !prev)}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                >
                  <div className="relative">
                    <img
                      src={user.photo || '/default-avatar.jpg'}
                      alt="User"
                      className="w-10 h-10 rounded-full object-cover border-2 border-[rgb(var(--accent))]"
                    />
                    <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-[rgb(var(--accent))] border-2 border-[rgb(var(--bg-card))] rounded-full"></div>
                  </div>
                  <div className="flex flex-col items-start max-w-[8rem] lg:max-w-[10rem]">
                    <span className="text-sm font-semibold text-[rgb(var(--text-primary))] truncate">
                      {user.fullName || user.email?.split('@')[0]}
                    </span>
                    <span className="text-xs text-[rgb(var(--text-muted))] truncate">{user.email}</span>
                  </div>
                  <ChevronDown className={`w-4 h-4 text-[rgb(var(--accent))] transition-transform duration-200 ${showDropdown ? 'rotate-180' : ''}`} />
                </motion.div>

                {/* Mobile User Menu Button */}
                <motion.div
                  className="sm:hidden flex items-center gap-2 cursor-pointer bg-[rgb(var(--bg-card))] px-3 py-2 rounded-full shadow-md border border-[rgb(var(--border))]"
                  onClick={() => setShowDropdown((prev) => !prev)}
                  whileTap={{ scale: 0.95 }}
                >
                  <img
                    src={user.photo || '/default-avatar.jpg'}
                    alt="User"
                    className="w-8 h-8 rounded-full object-cover border-2 border-[rgb(var(--accent))]"
                  />
                  <ChevronDown className={`w-4 h-4 text-[rgb(var(--accent))] transition-transform duration-200 ${showDropdown ? 'rotate-180' : ''}`} />
                </motion.div>

                {/* Enhanced Dropdown Menu */}
                <AnimatePresence>
                  {showDropdown && (
                    <motion.div
                      initial={{ opacity: 0, y: -10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -10, scale: 0.95 }}
                      transition={{ duration: 0.2 }}
                      className="fixed left-4 right-4 top-[72px] w-auto sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-3 sm:w-80 bg-[rgb(var(--bg-elevated))] rounded-2xl shadow-xl z-[100] border border-[rgb(var(--border))] overflow-hidden"
                    >
                      {/* Profile Header */}
                      <div className="bg-gradient-to-r from-[rgb(var(--accent))] to-[rgb(var(--accent-hover))] px-5 py-4 sm:px-6">
                        <div className="flex items-center gap-4">
                          <div className="relative shrink-0">
                            <img
                              src={user.photo || '/default-avatar.jpg'}
                              className="w-14 h-14 sm:w-16 sm:h-16 rounded-full border-[3px] border-white object-cover shadow-lg"
                              alt="Profile"
                            />
                            <button
                              onClick={handleProfileClick}
                              className="absolute -bottom-1 -right-1 w-7 h-7 bg-white rounded-full  shadow-md flex items-center justify-center hover:bg-gray-50 transition-colors border-2 border-white group"
                            >
                              <Camera className="w-3.5 h-3.5 text-[rgb(var(--accent))] group-hover:scale-110 transition-transform" />
                            </button>
                          </div>
                          <div className="flex-1 min-w-0">
                            <h3 className="text-white font-bold text-lg truncate">
                              {user.fullName || user.email?.split('@')[0]}
                            </h3>
                            <p className="text-white/90 text-sm truncate">{user.email}</p>
                            <p className="text-white/70 text-xs mt-1">
                              {formatJoinDate(user.createdAt)}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Menu Items */}
                      <div className="py-2">
                        <motion.button
                          onClick={handleProfileClick}
                          className="w-full flex items-center gap-3 px-6 py-3 bg-[rgb(var(--bg-elevated))] hover:bg-[rgb(var(--bg-elevated-alt))] transition-colors group"
                          whileHover={{ x: 4 }}
                        >
                          <User className="w-5 h-5 text-[rgb(var(--accent))] group-hover:text-[rgb(var(--accent-hover))]" />
                          <div className="flex-1 text-left">
                            <p className="font-medium text-[rgb(var(--text-primary))]">My Profile</p>
                            <p className="text-xs text-[rgb(var(--text-muted))]">Manage your account</p>
                          </div>
                          <Edit3 className="w-4 h-4 text-[rgb(var(--text-muted))] group-hover:text-[rgb(var(--text-secondary))]" />
                        </motion.button>

                        <motion.button
                          onClick={handleSettingsClick}
                          className="w-full flex items-center gap-3 px-6 py-3 bg-[rgb(var(--bg-elevated))] hover:bg-[rgb(var(--bg-elevated-alt))] transition-colors group"
                          whileHover={{ x: 4 }}
                        >
                          <Settings className="w-5 h-5 text-[rgb(var(--accent))] group-hover:text-[rgb(var(--accent-hover))]" />
                          <div className="flex-1 text-left">
                            <p className="font-medium text-[rgb(var(--text-primary))]">Settings</p>
                            <p className="text-xs text-[rgb(var(--text-muted))]">Preferences & privacy</p>
                          </div>
                        </motion.button>

                        <motion.button
                          onClick={() => {
                            navigate('/notifications');
                            setShowDropdown(false);
                          }}
                          className="w-full flex items-center gap-3 px-6 py-3 bg-[rgb(var(--bg-elevated))] hover:bg-[rgb(var(--bg-elevated-alt))] transition-colors group"
                          whileHover={{ x: 4 }}
                        >
                          <Bell className="w-5 h-5 text-[rgb(var(--accent))] group-hover:text-[rgb(var(--accent-hover))]" />
                          <div className="flex-1 text-left">
                            <p className="font-medium text-[rgb(var(--text-primary))]">Notifications</p>
                            <p className="text-xs text-[rgb(var(--text-muted))]">Alerts & updates</p>
                          </div>
                          {unreadCount > 0 && (
                            <span className="bg-red-500 text-white text-xs px-2 py-1 rounded-full min-w-[1.5rem] text-center">
                              {unreadCount > 99 ? '99+' : unreadCount}
                            </span>
                          )}
                        </motion.button>

                        <motion.button
                          onClick={() => setDarkMode(!darkMode)}
                          className="w-full flex items-center gap-3 px-6 py-3 bg-[rgb(var(--bg-elevated))] hover:bg-[rgb(var(--bg-elevated-alt))] transition-colors group"
                          whileHover={{ x: 4 }}
                        >
                          {darkMode ? (
                            <Sun className="w-5 h-5 text-[rgb(var(--accent))] group-hover:text-[rgb(var(--accent-hover))]" />
                          ) : (
                            <Moon className="w-5 h-5 text-[rgb(var(--accent))] group-hover:text-[rgb(var(--accent-hover))]" />
                          )}
                          <div className="flex-1 text-left">
                            <p className="font-medium text-[rgb(var(--text-primary))]">Theme</p>
                            <p className="text-xs text-[rgb(var(--text-muted))]">
                              {darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
                            </p>
                          </div>
                        </motion.button>

                        <hr className="my-2 border-[rgb(var(--border))]" />

                        <motion.button
                          onClick={handleLogout}
                          className="w-full flex items-center gap-3 px-6 py-3 bg-[rgb(var(--bg-elevated))] hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors group"
                          whileHover={{ x: 4 }}
                        >
                          <LogOut className="w-5 h-5 text-red-500 group-hover:text-red-600" />
                          <div className="flex-1 text-left">
                            <p className="font-medium text-red-600">Sign Out</p>
                            <p className="text-xs text-red-500">Come back soon!</p>
                          </div>
                        </motion.button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ) : (
              <motion.button
                onClick={onLoginClick}
                className="bg-[rgb(var(--accent))] text-white font-semibold px-6 py-2.5 rounded-full hover:bg-[rgb(var(--accent-hover))] hover:shadow-lg transition-all duration-200 flex items-center gap-2 shadow-md"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                <UserCircle2 className="w-5 h-5" />
                <span className="hidden sm:inline">Get Started</span>
                <span className="sm:hidden">Login</span>
              </motion.button>
            )}
          </div>
        </div>
      </div>

    </header >
  );
};

export default Header;
