import React, { useState, useEffect, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  BrainCircuit,
  Bot,
  FileCode,
  Star,
  Users,
  Zap,
  Shield,
  ArrowRight,
  CheckCircle,
  Sparkles,
  Globe,
  Trophy
} from 'lucide-react';

import Header from '../pages/InterviewPrep/components/Header';
import Footer from '../pages/InterviewPrep/components/Footer';
import SignUp from '../pages/Auth/SignUp';
import Login from '../pages/Auth/Login';
import ForgotPassword from '../pages/Auth/ForgotPassword';
import { APP_FEATURES } from '../utils/data';
import { UserContext } from '../context/UserContext.jsx';
import { ChatbotContext } from '../context/ChatBotContext.jsx';
import HeroSection from './InterviewPrep/components/HeroSection';
import FeedbackModal from '../components/Modals/FeedbackModal';
import axios from 'axios';
import { API } from '../utils/apiPaths';

const testimonials = [
  {
    id: 1,
    name: 'Aman Gupta',
    role: 'Frontend Engineer',
    feedback: 'This AI helped me crack my dream job. The custom Q&A and intuitive UI made practice seamless!',
    avatar: 'https://i.pravatar.cc/40?img=5'
  },
  {
    id: 2,
    name: 'Sneha Roy',
    role: 'Backend Developer',
    feedback: 'Highly impressed with the interview-specific questions. The AI-generated answers were detailed and helpful.',
    avatar: 'https://i.pravatar.cc/40?img=7'
  },
  {
    id: 3,
    name: 'Rahul Kumar',
    role: 'DevOps Engineer',
    feedback: 'Loved the session saving and export feature. Feels like a smart AI journal for interviews.',
    avatar: 'https://i.pravatar.cc/40?img=9'
  }
];

const faqs = [
  {
    question: 'What is Interviewer Club?',
    answer: 'Interviewer Club is an intelligent platform that helps you prepare for interviews using AI-generated questions and answers tailored to your role.'
  },
  {
    question: 'Can I customize my interview topics?',
    answer: 'Yes, you can select your domain, and the system will generate questions specific to your selection.'
  },
  {
    question: 'Is it free to use?',
    answer: 'We offer a free tier with basic features. Premium features will be added soon.'
  }
];

const LandingPage = () => {
  const [showModal, setShowModal] = useState(false);
  const [isLogin, setIsLogin] = useState(false);
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [loading, setLoading] = useState(true);
  const { user } = useContext(UserContext);
  const navigate = useNavigate();

  const [stats, setStats] = useState({ totalUsers: '10K+' });
  const [feedbackList, setFeedbackList] = useState([]);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const response = await axios.get(API.PUBLIC.GET_STATS);
        if (response.data.success) {
          // Format number if needed, e.g., 1200 -> 1.2K+ could be done here, 
          // but for now user likely wants the "real" number like "12,345"
          // Or keep "10K+" logic if raw number is small? 
          // Requirement says "Active Users count real from database".
          // So let's use the formatted locale string or raw number.
          const val = response.data.stats.totalUsers;
          const formatted = val > 10000 ? (val / 1000).toFixed(1) + 'K+' : val.toLocaleString();
          setStats({ totalUsers: formatted });
        }
      } catch (error) {
        console.error('Failed to fetch public stats', error);
      }
    };
    fetchStats();

    const fetchFeedbacks = async () => {
      try {
        const response = await axios.get(API.FEEDBACK.PUBLIC);
        if (response.data && response.data.length > 0) {
          setFeedbackList(response.data);
        } else {
          // Fallback to static if no real feedback yet? 
          // Or just use the static list defined at top as initial state? 
          // Let's set it if we have data, otherwise keep empty array and we can conditionally render.
          // But wait, the component iterates `testimonials` variable currently.
          // I should modify the render to use `feedbackList.length > 0 ? feedbackList : testimonials`
        }
      } catch (error) {
        console.error('Failed to fetch feedback', error);
      }
    };
    fetchFeedbacks();
  }, []);

  const openModal = (type = 'login') => {
    navigate(type === 'login' ? '/login' : '/signup');
  };

  const closeModal = () => {
    // No-op
  };
  const toggleAuth = () => {
    setIsLogin((prev) => !prev);
    setIsForgotPassword(false);
  };

  const showForgotPassword = () => {
    setIsForgotPassword(true);
  };

  const handleRateExperience = () => {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      setShowFeedbackModal(true);
    } else {
      navigate('/login');
    }
  };

  const navigateToAuth = (type) => {
    if (type === 'login') {
      setIsLogin(true);
      setIsForgotPassword(false);
    } else if (type === 'register') {
      setIsLogin(false);
      setIsForgotPassword(false);
    }
  };

  const handleGetStarted = () => {
    if (user || localStorage.getItem('user')) {
      navigate('/dashboard');
    } else {
      openModal();
    }
  };

  const handleGoCodebase = () => {
    if (user || localStorage.getItem('user')) {
      navigate('/codebase');
    } else {
      openModal();
    }
  };

  useEffect(() => {
    const timeout = setTimeout(() => setLoading(false), 1000);
    return () => clearTimeout(timeout);
  }, []);



  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[rgb(var(--bg-body))]">
        <div className="flex flex-col items-center gap-6">
          <div className="flex space-x-3">
            <div className="w-5 h-5 rounded-full bg-[rgb(var(--accent))] animate-ping [animation-delay:-0.30s]"></div>
            <div className="w-5 h-5 rounded-full bg-[rgb(var(--accent-hover))] animate-ping [animation-delay:-0.35s]"></div>
            <div className="w-5 h-5 rounded-full bg-[rgb(var(--accent))] animate-ping"></div>
          </div>
          <div className="text-center">
            <div className="flex items-center justify-center gap-2 animate-pulse">
              <Bot className="w-7 h-7 text-[rgb(var(--accent))] drop-shadow-md" />
              <h1 className="text-xl md:text-2xl font-bold text-[rgb(var(--text-primary))] tracking-wide">
                Interviewer Club
              </h1>
            </div>
            <p className="text-sm md:text-base text-[rgb(var(--text-secondary))] mt-2 animate-fade-in-slow">
              Setting up your landing page, hold tight...
            </p>
          </div>
          <div className="w-48 h-2 bg-[rgb(var(--bg-card-alt))] rounded-full overflow-hidden">
            <div className="h-full bg-[rgb(var(--accent))] animate-loading-bar rounded-full"></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="font-[Urbanist] bg-gradient-hero min-h-screen">
      <Header onLoginClick={openModal} />

      {/* Hero Section with Enhanced Mobile Design */}

      <HeroSection onLoginClick={openModal} stats={stats} />

      {/* MCQ Test Highlight Section */}
      <section className="px-4 sm:px-6 lg:px-8 py-20 bg-gradient-to-br from-[rgb(var(--accent))] via-[#4F46E5] to-[rgb(var(--accent-hover))] relative overflow-hidden">
        <div className="max-w-6xl mx-auto relative z-10">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8 }}
            className="text-center text-white"
          >
            <div className="inline-flex items-center justify-center w-20 h-20 bg-white/10 backdrop-blur-sm rounded-full mb-8 border border-white/20">
              <BrainCircuit className="w-10 h-10 text-white" />
            </div>

            <h2 className="text-4xl sm:text-5xl lg:text-6xl font-bold mb-6">
              Test Your Knowledge with
              <span className="block text-white">
                AI-Powered MCQ Tests
              </span>
            </h2>

            <p className="text-xl sm:text-2xl text-white/80 max-w-4xl mx-auto mb-12 leading-relaxed">
              Challenge yourself with 30 AI-generated multiple choice questions tailored to your expertise.
              Get instant evaluation, detailed feedback, and comprehensive results delivered to your email.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-12">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: 0.1 }}
                className="bg-white/5 backdrop-blur-sm rounded-2xl p-6 border border-white/10 hover:bg-white/10 transition-all"
              >
                <div className="w-12 h-12 bg-black rounded-full flex items-center justify-center mx-auto mb-4">
                  <CheckCircle className="w-6 h-6 text-white" />
                </div>
                <h3 className="text-xl font-bold mb-2">30 AI Questions</h3>
                <p className="text-white/70">Personalized questions based on your topic and experience level</p>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: 0.2 }}
                className="bg-white/5 backdrop-blur-sm rounded-2xl p-6 border border-white/10 hover:bg-white/10 transition-all"
              >
                <div className="w-12 h-12 bg-highlight rounded-full flex items-center justify-center mx-auto mb-4">
                  <Zap className="w-6 h-6 text-white" />
                </div>
                <h3 className="text-xl font-bold mb-2">Instant Results</h3>
                <p className="text-white/70">AI evaluation with detailed explanations and improvement tips</p>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: 0.3 }}
                className="bg-white/5 backdrop-blur-sm rounded-2xl p-6 border border-white/10 hover:bg-white/10 transition-all"
              >
                <div className="w-12 h-12 bg-primary rounded-full flex items-center justify-center mx-auto mb-4">
                  <Trophy className="w-6 h-6 text-white" />
                </div>
                <h3 className="text-xl font-bold mb-2">Email Report</h3>
                <p className="text-white/70">Comprehensive analysis sent directly to your inbox</p>
              </motion.div>
            </div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.8, delay: 0.4 }}
              className="flex flex-col sm:flex-row gap-4 justify-center items-center"
            >
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => user ? navigate('/mcq-test') : openModal()}
                className="inline-flex items-center gap-3 px-8 py-4 bg-white hover:bg-white/90 text-[rgb(var(--accent))] rounded-full font-bold text-lg hover:shadow-lg transition-all duration-300 shadow-md"
              >
                <BrainCircuit className="w-6 h-6" />
                <span>Start MCQ Test</span>
                <ArrowRight className="w-5 h-5" />
              </motion.button>

              <div className="flex items-center gap-2 text-white/80">
                <Shield className="w-5 h-5" />
                <span className="text-sm">Free • No Credit Card Required</span>
              </div>
            </motion.div>

            {/* Background decoration */}
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
              <div className="absolute -top-40 -right-40 w-80 h-80 bg-white/10 rounded-full blur-3xl" />
              <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-white/10 rounded-full blur-3xl" />
            </div>
          </motion.div>
        </div>
      </section>


      {/* Enhanced Features Section - Modern Design */}
      <section className="px-4 sm:px-6 lg:px-8 py-20 bg-[rgb(var(--bg-body-alt))]">
        <div className="max-w-7xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8 }}
            className="text-center mb-16"
          >
            <h2 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-[rgb(var(--text-primary))] mb-6">
              App <span className="bg-gradient-to-r from-purple-600 to-pink-600 dark:from-purple-400 dark:to-pink-400 bg-clip-text text-transparent">Features</span>
            </h2>
            <p className="text-lg sm:text-xl text-[rgb(var(--text-secondary))] max-w-3xl mx-auto">
              Discover powerful tools designed to accelerate your interview preparation journey
            </p>
          </motion.div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
            {APP_FEATURES.map((feature, index) => {
              // Icon mapping
              const IconComponent = {
                'MessageSquare': BrainCircuit,
                'ClipboardCheck': CheckCircle,
                'Code': FileCode,
                'BookOpen': Bot,
                'Library': Users,
                'FolderOpen': Shield,
                'Bot': Sparkles,
                'User': Star,
                'Network': Globe
              }[feature.icon] || BrainCircuit;

              return (
                <motion.div
                  key={feature.id}
                  initial={{ opacity: 0, y: 40 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.6, delay: index * 0.08 }}
                  whileHover={{
                    y: -8,
                    transition: { duration: 0.3 }
                  }}
                  onClick={() => {
                    if (feature.link && feature.link !== '#') {
                      if (user || localStorage.getItem('user')) {
                        navigate(feature.link);
                      } else {
                        openModal();
                      }
                    }
                  }}
                  className="group relative bg-white dark:bg-[rgb(var(--bg-card))] p-6 sm:p-8 rounded-3xl border border-gray-200 dark:border-[rgb(var(--border))] shadow-lg hover:shadow-2xl transition-all duration-500 overflow-hidden cursor-pointer"
                >
                  {/* Gradient Background Effect */}
                  <div className={`absolute inset-0 bg-gradient-to-br ${feature.color} opacity-0 group-hover:opacity-5 dark:group-hover:opacity-10 transition-opacity duration-500`} />

                  {/* Icon with Gradient Background */}
                  <div className="relative z-10 mb-6">
                    <div className={`inline-flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16 bg-gradient-to-br ${feature.color} text-white rounded-2xl shadow-lg group-hover:scale-110 transition-transform duration-300`}>
                      <IconComponent className="w-7 h-7 sm:w-8 sm:h-8" />
                    </div>
                  </div>

                  {/* Content */}
                  <div className="relative z-10">
                    <h3 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-[rgb(var(--text-primary))] mb-3 group-hover:text-purple-600 dark:group-hover:text-purple-400 transition-colors duration-300">
                      {feature.title}
                    </h3>
                    <p className="text-gray-600 dark:text-[rgb(var(--text-secondary))] leading-relaxed mb-6 text-sm sm:text-base">
                      {feature.description}
                    </p>

                    {/* Always Visible Learn More Link */}
                    <button
                      className="inline-flex items-center text-purple-600 dark:text-purple-400 font-semibold text-sm sm:text-base hover:text-purple-700 dark:hover:text-purple-300 transition-all duration-300 group/link"
                    >
                      <span>Learn more</span>
                      <ArrowRight className="w-4 h-4 ml-2 group-hover/link:translate-x-1 transition-transform duration-300" />
                    </button>
                  </div>

                  {/* Decorative Corner Element */}
                  <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-purple-500/5 to-pink-500/5 dark:from-purple-500/10 dark:to-pink-500/10 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-500 transform translate-x-16 -translate-y-16" />
                </motion.div>
              );
            })}
          </div>

          {/* Call to Action */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, delay: 0.5 }}
            className="text-center mt-16"
          >
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={handleGetStarted}
              className="inline-flex items-center gap-3 px-8 py-4 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white rounded-full font-semibold hover:shadow-lg transition-all duration-300 shadow-md"
            >
              <span>Start Your Journey</span>
              <ArrowRight className="w-5 h-5" />
            </motion.button>
          </motion.div>
        </div>
      </section>

      {/* Enhanced Testimonials Section */}
      <section className="py-20 bg-[rgb(var(--bg-body))]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8 }}
            className="text-center mb-16"
          >
            <h2 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-[rgb(var(--text-primary))] mb-6">
              What <span className="text-[rgb(var(--text-primary))]">Users Say</span>
            </h2>
            <p className="text-lg sm:text-xl text-[rgb(var(--text-secondary))] max-w-3xl mx-auto">
              Join thousands of developers who have transformed their interview skills
            </p>

            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={handleRateExperience}
              className="mt-8 px-6 py-2.5 bg-gradient-to-r from-[rgb(var(--accent))] to-purple-600 text-white rounded-xl font-medium shadow-lg shadow-purple-500/20 flex items-center gap-2 mx-auto"
            >
              <Star className="w-4 h-4 fill-current" />
              Rate Your Experience
            </motion.button>


            {/* Rating Display */}
            <div className="flex items-center justify-center gap-4 mt-8">
              <div className="flex items-center gap-1">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className="w-6 h-6 text-[rgb(var(--accent))] fill-current" />
                ))}
              </div>
              <div className="text-[rgb(var(--text-secondary))]">
                <span className="font-bold text-2xl text-[rgb(var(--text-primary))]">4.9</span> out of 5
              </div>
              <div className="hidden sm:block text-[rgb(var(--text-muted))]">
                Based on 1,000+ reviews
              </div>
            </div>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 mb-12">
            {(feedbackList.length > 0 ? feedbackList : testimonials).map((item, index) => (
              <motion.div
                key={item._id || item.id}
                initial={{ opacity: 0, y: 40 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: index * 0.15 }}
                whileHover={{ y: -10, transition: { duration: 0.3 } }}
                className="group relative bg-[rgb(var(--bg-card))] rounded-2xl shadow-lg hover:shadow-2xl hover:bg-[rgb(var(--bg-card-alt))] transition-all duration-500 p-8 border border-[rgb(var(--border))] overflow-hidden"
              >
                {/* Background Gradient */}
                <div className="absolute inset-0 bg-gradient-to-br from-[rgb(var(--accent))]/5 to-[rgb(var(--accent-hover))]/5 opacity-0 group-hover:opacity-100 transition-opacity duration-500" />

                {/* Quote Icon */}
                <div className="relative z-10 mb-6">
                  <div className="w-12 h-12 bg-[rgb(var(--accent))] rounded-full flex items-center justify-center text-white font-bold text-2xl shadow-md">
                    "
                  </div>
                </div>

                {/* Testimonial Content */}
                <div className="relative z-10">
                  <p className="text-[rgb(var(--text-secondary))] text-lg leading-relaxed mb-6 italic">
                    "{item.comment || item.feedback}"
                  </p>

                  {/* Rating */}
                  <div className="flex items-center gap-1 mb-4">
                    {[...Array(5)].map((_, i) => (
                      <Star key={i} className={`w-4 h-4 ${i < (item.rating || 5) ? "text-[rgb(var(--accent))]" : "text-gray-300"} fill-current`} />
                    ))}
                  </div>

                  {/* User Info */}
                  <div className="flex items-center gap-4">
                    <div className="relative">
                      <img
                        src={item.user?.photo || item.avatar || `https://ui-avatars.com/api/?name=${item.user?.fullName || item.name || 'User'}&background=random`}
                        className="w-14 h-14 rounded-full object-cover border-2 border-[rgb(var(--accent))]"
                        alt={item.user?.fullName || item.name}
                      />
                      <div className="absolute -bottom-1 -right-1 w-6 h-6 bg-[rgb(var(--accent))] rounded-full border-2 border-[rgb(var(--bg-card))] flex items-center justify-center">
                        <CheckCircle className="w-3 h-3 text-white" />
                      </div>
                    </div>
                    <div>
                      <h4 className="font-bold text-[rgb(var(--text-primary))] text-lg">{item.user?.fullName || item.name}</h4>
                      <p className="text-[rgb(var(--accent))] font-medium">{item.user?.jobTitle || item.role || 'Verified User'}</p>
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>



          {/* Trust Indicators */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, delay: 0.3 }}
            className="grid grid-cols-2 md:grid-cols-4 gap-8 mt-16 pt-16 border-t border-[rgb(var(--border-subtle))]"
          >
            {[
              { icon: Users, label: "Active Users", value: stats.totalUsers },
              { icon: Globe, label: "Countries", value: "50+" },
              { icon: Trophy, label: "Success Rate", value: "95%" },
              { icon: Shield, label: "Uptime", value: "99.9%" }
            ].map((stat, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, scale: 0.8 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: 0.5 + index * 0.1 }}
                className="text-center"
              >
                <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-r from-highlight to-pink-500 text-white rounded-2xl mb-4 shadow-button-primary">
                  <stat.icon className="w-8 h-8" />
                </div>
                <div className="font-bold text-2xl text-[rgb(var(--text-primary))]">{stat.value}</div>
                <div className="text-[rgb(var(--text-secondary))]">{stat.label}</div>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>


      {/* Enhanced Why Choose Section */}
      <section className="px-4 sm:px-6 lg:px-8 py-20 bg-[rgb(var(--bg-body-alt))]">
        <div className="max-w-7xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8 }}
            className="text-center mb-16"
          >
            <h2 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-[rgb(var(--text-primary))] mb-6">
              Why Choose <span className="text-[rgb(var(--text-primary))]">Interviewer Club?</span>
            </h2>
            <p className="text-lg sm:text-xl text-[rgb(var(--text-secondary))] max-w-3xl mx-auto">
              Experience the future of interview preparation with our cutting-edge AI technology
            </p>
          </motion.div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 lg:gap-12">
            {[
              {
                title: 'Tailored Q&A',
                text: 'Generate interview questions specific to your role and experience level, powered by advanced AI that understands industry trends and requirements.',
                icon: BrainCircuit,
                color: 'from-highlight to-pink-500'
              },
              {
                title: 'Interactive Practice',
                text: 'Expand, edit, and regenerate answers. Practice like it\'s a real interview, with flexibility and depth that adapts to your learning style.',
                icon: Zap,
                color: 'from-primary to-indigo-600'
              },
              {
                title: 'Session History',
                text: 'Save and revisit your past Q&A sessions. Export them as PDFs or markdown files for future reference and continuous improvement.',
                icon: Shield,
                color: 'from-secondary to-cyan-500'
              }
            ].map((item, idx) => (
              <motion.div
                key={idx}
                initial={{ opacity: 0, y: 40 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: idx * 0.2 }}
                whileHover={{
                  y: -10,
                  transition: { duration: 0.3 }
                }}
                className="group relative bg-[rgb(var(--bg-card))] border border-[rgb(var(--border-subtle))] p-8 rounded-3xl shadow-lg hover:shadow-2xl hover:bg-[rgb(var(--bg-card-alt))] transition-all duration-500 overflow-hidden"
              >
                {/* Background Effects */}
                <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-secondary/5 opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-primary/10 to-secondary/10 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-500 transform translate-x-16 -translate-y-16" />

                {/* Icon */}
                <div className="relative z-10 mb-6">
                  <div className={`inline-flex items-center justify-center w-16 h-16 bg-gradient-to-r ${item.color} text-white rounded-2xl shadow-button-primary group-hover:scale-110 transition-transform duration-300`}>
                    <item.icon className="w-8 h-8" />
                  </div>
                </div>

                {/* Content */}
                <div className="relative z-10">
                  <h3 className="text-2xl font-bold text-[rgb(var(--text-primary))] mb-4 group-hover:text-highlight transition-colors duration-300">
                    {item.title}
                  </h3>
                  <p className="text-[rgb(var(--text-secondary))] leading-relaxed text-lg">
                    {item.text}
                  </p>
                </div>

                {/* Decorative Elements */}
                <div className="absolute bottom-4 right-4 opacity-5 group-hover:opacity-10 transition-opacity duration-500">
                  <item.icon className="w-24 h-24 text-[rgb(var(--text-muted))]" />
                </div>
              </motion.div>
            ))}
          </div>

          {/* Additional Benefits */}
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, delay: 0.4 }}
            className="mt-20 grid grid-cols-2 md:grid-cols-4 gap-8"
          >
            {[
              { label: "AI-Powered", icon: Bot },
              { label: "Real-time Feedback", icon: Zap },
              { label: "Secure & Private", icon: Shield },
              { label: "24/7 Available", icon: Globe }
            ].map((benefit, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, scale: 0.8 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: 0.6 + index * 0.1 }}
                className="text-center p-6 bg-[rgb(var(--bg-card))] border border-[rgb(var(--border-subtle))] rounded-2xl hover:bg-[rgb(var(--bg-card-alt))] transition-all"
              >
                <benefit.icon className="w-12 h-12 mx-auto mb-3 text-primary" />
                <div className="font-semibold text-[rgb(var(--text-primary))]">{benefit.label}</div>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* Enhanced FAQ Section */}
      <section className="bg-[rgb(var(--bg-body))] py-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8 }}
            className="text-center mb-16"
          >
            <h2 className="text-4xl sm:text-5xl font-bold text-[rgb(var(--text-primary))] mb-6">
              Frequently Asked <span className="text-[rgb(var(--text-primary))]">Questions</span>
            </h2>
            <p className="text-lg sm:text-xl text-[rgb(var(--text-secondary))]">
              Everything you need to know about Interviewer Club
            </p>
          </motion.div>

          <div className="space-y-6">
            {faqs.map((faq, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: index * 0.1 }}
              >
                <details className="group bg-[rgb(var(--bg-card))] p-6 rounded-2xl shadow-lg border border-[rgb(var(--border-subtle))] hover:shadow-xl hover:bg-[rgb(var(--bg-card-alt))] transition-all duration-300">
                  <summary className="flex items-center justify-between font-bold text-lg text-[rgb(var(--text-primary))] cursor-pointer list-none">
                    <span className="pr-4">{faq.question}</span>
                    <div className="flex-shrink-0">
                      <div className="w-8 h-8 bg-gradient-to-r from-highlight to-pink-500 rounded-full flex items-center justify-center text-white transform group-open:rotate-45 transition-transform duration-300 shadow-button-primary">
                        <span className="text-xl leading-none">+</span>
                      </div>
                    </div>
                  </summary>
                  <div className="mt-4 pt-4 border-t border-[rgb(var(--border-subtle))]">
                    <p className="text-[rgb(var(--text-secondary))] leading-relaxed">{faq.answer}</p>
                  </div>
                </details>
              </motion.div>
            ))}
          </div>

          {/* Contact Support */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, delay: 0.5 }}
            className="text-center mt-16 p-8 bg-gradient-to-r from-highlight to-pink-500 rounded-3xl text-white shadow-button-primary"
          >
            <h3 className="text-2xl font-bold mb-4">Still have questions?</h3>
            <p className="text-white/80 mb-6">
              Our support team is here to help you get the most out of Interviewer Club
            </p>
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => navigate('/support')}
              className="px-8 py-3 bg-white text-black rounded-xl font-semibold hover:bg-gray-50 transition-colors shadow-lg"
            >
              Contact Support
            </motion.button>
          </motion.div>
        </div>
      </section>

      <FeedbackModal 
        isOpen={showFeedbackModal} 
        onClose={() => setShowFeedbackModal(false)} 
      />

      <Footer />
    </div>
  );
};

export default LandingPage;