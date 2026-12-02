import React from 'react';
import { PawPrint } from 'lucide-react';
import { Link } from 'react-router-dom';

interface AuthLayoutProps {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
}

const AuthLayout: React.FC<AuthLayoutProps> = ({ children, title, subtitle }) => {
  return (
    <div className="min-h-screen flex bg-gray-50">
      {/* Left Side - Image */}
      <div className="hidden lg:flex w-1/2 bg-indigo-600 items-center justify-center relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-indigo-600 to-purple-700 opacity-90 mix-blend-multiply z-10" />
        <img 
            src="https://images.unsplash.com/photo-1583337130417-3346a1be7dee?ixlib=rb-4.0.3&auto=format&fit=crop&w=1000&q=80" 
            alt="Pet Grooming" 
            className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="relative z-20 p-12 text-white max-w-lg">
          <div className="flex items-center space-x-3 mb-6">
            <div className="bg-white/20 p-2 rounded-xl backdrop-blur-sm">
              <img src="/logo.png" alt="GroomMe Logo" className="w-10 h-10" />
            </div>
            <span className="text-2xl font-bold tracking-wider">GroomMe</span>
          </div>
          <h1 className="text-5xl font-bold mb-6 leading-tight">Prenditi cura dei tuoi amici a 4 zampe</h1>
          <p className="text-xl text-indigo-100 font-light leading-relaxed">
            La piattaforma completa per gestire prenotazioni, clienti e servizi del tuo centro di toelettatura.
          </p>
        </div>
      </div>

      {/* Right Side - Form */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-8 bg-white">
        <div className="max-w-md w-full space-y-8">
          <div className="text-center lg:text-left">
            <h2 className="text-3xl font-extrabold text-gray-900 tracking-tight">{title}</h2>
            {subtitle && <p className="mt-2 text-sm text-gray-500">{subtitle}</p>}
          </div>
          {children}

          <div className="mt-8 pt-6 border-t border-gray-100 flex justify-center space-x-6 text-xs text-gray-400">
            <Link to="/privacy-policy" className="hover:text-indigo-600 transition-colors">Privacy Policy</Link>
            <span>&bull;</span>
            <Link to="/terms-of-service" className="hover:text-indigo-600 transition-colors">Termini e Condizioni</Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AuthLayout;
