import React, { createContext, useState, useEffect, ReactNode } from "react";
import { apiService } from "../../../services/api";
import type { User, LoginRequest, LoginResponse } from "../../../types";

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (credentials: LoginRequest) => Promise<User>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Check if user is logged in on app start
    const savedUser = localStorage.getItem("user");
    const savedToken = localStorage.getItem("token");

    if (savedUser && savedToken) {
      try {
        const userData = JSON.parse(savedUser);
        setUser(userData);
        // Verify token is still valid (silently, don't clear on network errors)
        apiService.verify().catch((error: any) => {
          // Only clear if it's an authentication error (401), not network errors
          if (
            error.status === 401 ||
            (error.message && error.message.includes("401"))
          ) {
            localStorage.removeItem("user");
            localStorage.removeItem("token");
            setUser(null);
          }
        });
      } catch (error) {
        console.error("Error parsing saved user:", error);
        localStorage.removeItem("user");
        localStorage.removeItem("token");
      }
    }
    setLoading(false);
  }, []);

  const login = async (credentials: LoginRequest): Promise<User> => {
    try {
      // Try to get client's public IP from multiple sources
      let clientIp: string | undefined;
      
      // Try ipify.org first (most reliable)
      try {
        const ipResponse = await fetch('https://api.ipify.org?format=json', { 
          method: 'GET',
          signal: AbortSignal.timeout(3000) // 3 second timeout
        });
        if (ipResponse.ok) {
          const ipData = await ipResponse.json();
          if (ipData.ip && ipData.ip.trim() !== '') {
            clientIp = ipData.ip.trim();
            console.log('Got public IP from ipify:', clientIp);
          }
        }
      } catch (ipError) {
        // Try alternative service if ipify fails
        try {
          const altResponse = await fetch('https://api64.ipify.org?format=json', {
            method: 'GET',
            signal: AbortSignal.timeout(2000)
          });
          if (altResponse.ok) {
            const altData = await altResponse.json();
            if (altData.ip && altData.ip.trim() !== '') {
              clientIp = altData.ip.trim();
              console.log('Got public IP from ipify64:', clientIp);
            }
          }
        } catch (altError) {
          console.warn('Could not fetch public IP from any service:', altError);
        }
      }

      // Include client IP in login request (even if undefined, backend will extract from headers)
      const response: LoginResponse = await apiService.login({
        ...credentials,
        clientIp,
      });
      setUser(response.user);
      localStorage.setItem("user", JSON.stringify(response.user));
      localStorage.setItem("token", response.token);
      return response.user;
    } catch (error: any) {
      throw new Error(error.message || "Invalid email or password");
    }
  };

  const logout = async (): Promise<void> => {
    try {
      // Call logout API to log the logout event
      await apiService.logout();
    } catch (error) {
      // Log error but continue with logout even if API call fails
      console.error("Error logging out:", error);
    } finally {
      // Always clear local storage and user state
      setUser(null);
      localStorage.removeItem("user");
      localStorage.removeItem("token");
    }
  };

  const value: AuthContextType = {
    user,
    login,
    logout,
    loading,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export { AuthContext };
