import React, { createContext, useState, useEffect, ReactNode } from "react";
import { apiService } from "../../../services/api";
import type { User, LoginRequest, LoginResponse } from "../../../types";

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (credentials: LoginRequest) => Promise<User>;
  logout: () => void;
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
      const response: LoginResponse = await apiService.login(credentials);
      setUser(response.user);
      localStorage.setItem("user", JSON.stringify(response.user));
      localStorage.setItem("token", response.token);
      return response.user;
    } catch (error: any) {
      throw new Error(error.message || "Invalid email or password");
    }
  };

  const logout = (): void => {
    setUser(null);
    localStorage.removeItem("user");
    localStorage.removeItem("token");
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
