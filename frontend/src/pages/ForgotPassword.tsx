import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { Mail, AlertCircle, CheckCircle, ArrowLeft } from 'lucide-react';
import AuthLayout from '../components/AuthLayout';

const ForgotPassword = () => {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      await api.post('/auth/forgot-password', { email });
      setMessage('Se l\'email è registrata, riceverai a breve un codice di verifica.');
      
      // Redirect to ResetPassword page after a short delay
      setTimeout(() => {
          navigate('/reset-password', { state: { email } });
      }, 2000);
    } catch (err: any) {
      if (err.response?.status === 429) {
          setError('Troppi tentativi. Riprova tra qualche minuto.');
      } else {
          setError(err.response?.data?.msg || 'Errore durante la richiesta. Riprova più tardi.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout 
      title="Recupero Password" 
      subtitle="Inserisci la tua email per ricevere un codice di reset"
    >
      <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
        <div className="space-y-5">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
              Email
            </label>
            <div className="relative rounded-lg shadow-sm">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Mail className="h-5 w-5 text-gray-400" />
              </div>
              <input
                id="email"
                name="email"
                type="email"
                required
                className="block w-full pl-10 pr-3 py-3 border border-gray-300 rounded-lg leading-5 bg-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                placeholder="La tua email registrata"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>
        </div>

        {error && (
          <div className="rounded-lg bg-red-50 p-4 border border-red-200 flex items-center animate-pulse">
            <AlertCircle className="h-5 w-5 text-red-500 mr-3 flex-shrink-0" />
            <div className="text-sm text-red-700 font-medium">{error}</div>
          </div>
        )}

        {message && (
          <div className="rounded-lg bg-green-50 p-4 border border-green-200 flex items-center animate-pulse">
            <CheckCircle className="h-5 w-5 text-green-500 mr-3 flex-shrink-0" />
            <div className="text-sm text-green-700 font-medium">{message}</div>
          </div>
        )}

        <div>
          <button
            type="submit"
            disabled={loading}
            className={`group relative w-full flex justify-center py-3 px-4 border border-transparent text-sm font-bold rounded-lg text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 shadow-md transform transition hover:scale-[1.02] active:scale-[0.98] ${
              loading ? 'opacity-75 cursor-not-allowed' : ''
            }`}
          >
            {loading ? 'Invio in corso...' : 'Invia codice di verifica'}
          </button>
        </div>
        
        <div className="mt-6 text-center">
            <Link to="/login" className="flex items-center justify-center font-medium text-indigo-600 hover:text-indigo-500 transition-colors">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Torna al login
            </Link>
        </div>
      </form>
    </AuthLayout>
  );
};

export default ForgotPassword;
