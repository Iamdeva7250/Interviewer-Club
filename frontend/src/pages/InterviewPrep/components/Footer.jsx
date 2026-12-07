import React from 'react';
import { Bot, Twitter, Linkedin, Github, Globe } from 'lucide-react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';

const socialLinks = [
  {
    icon: <Linkedin className="w-5 h-5" />,
    link: 'https://www.linkedin.com/in/iamdeva7250/?isSelfProfile=true',
    label: 'LinkedIn'
  },
  {
    icon: <Github className="w-5 h-5" />,
    link: 'https://github.com/Iamdeva7250',
    label: 'GitHub'
  },
  {
    icon: <Twitter className="w-5 h-5" />,
    link: 'https://x.com/iamdeva7250',
    label: 'Twitter'
  },
  {
    icon: <Globe className="w-5 h-5" />,
    link: '',
    label: 'Portfolio'
  }
];

const Footer = () => {
  return (
    <footer className="bg-[rgb(var(--bg-card))] border-t border-[rgb(var(--border))]">
      <div className="max-w-6xl mx-auto px-6 py-12 flex flex-col md:flex-row items-center justify-between gap-6">
        {/* Logo & Brand */}
        <div className="flex items-center gap-3">
          <div className="p-2 bg-[rgb(var(--accent))]/10 rounded-full">
            <Bot className="text-[rgb(var(--accent))]" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[rgb(var(--text-primary))]">Interviewer <span className="text-[rgb(var(--accent))]">Club</span></h1>
            <p className="text-sm text-[rgb(var(--text-muted))]">Smart Interview Prep</p>
          </div>
        </div>

        {/* Social Media */}
        <div className="flex gap-4">
          {socialLinks.map((item, index) => (
            <motion.a
              key={index}
              href={item.link}
              target="_blank"
              rel="noopener noreferrer"
              whileHover={{ scale: 1.2, rotate: 5 }}
              className="text-[rgb(var(--accent))] hover:text-[rgb(var(--accent-hover))] transition-colors"
              title={item.label}
            >
              <div className="p-2 bg-[rgb(var(--bg-card-alt))] rounded-full shadow hover:shadow-md border border-[rgb(var(--border))]">
                {item.icon}
              </div>
            </motion.a>
          ))}
        </div>
      </div>

      <div className="text-center py-6 border-t border-[rgb(var(--border))] flex flex-col md:flex-row items-center justify-between gap-4 max-w-6xl mx-auto px-6">
        <div className="text-sm text-[rgb(var(--text-muted))]">
          © {new Date().getFullYear()} Interviewer Club. All rights reserved.
        </div>
        <div className="flex gap-6 text-sm">
          <Link to="/privacy-policy" className="text-[rgb(var(--text-muted))] hover:text-[rgb(var(--accent))] transition-colors">
            Privacy Policy
          </Link>
          <Link to="/terms-and-conditions" className="text-[rgb(var(--text-muted))] hover:text-[rgb(var(--accent))] transition-colors">
            Terms & Conditions
          </Link>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
