import React, { createContext, useState, useContext, useEffect } from "react";

const AuthContext = createContext();

// Dummy users
const users = {
  "incharge@imamclinic": {
    password: "asani.io",
    role: "incharge",
    name: "Shift Incharge",
    nursingStation: "Ward-3",
  },
  "manager@imamclinic": {
    password: "asani.io",
    role: "manager",
    name: "Manager User",
  },
  "admin@imamclinic": {
    password: "asani.io",
    role: "admin",
    name: "Admin User",
  },
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Check if user is logged in on app start
    const savedUser = localStorage.getItem("hospitalUser");
    if (savedUser) {
      setUser(JSON.parse(savedUser));
    }
    setLoading(false);
  }, []);

  const login = (email, password) => {
    return new Promise((resolve, reject) => {
      setTimeout(() => {
        const userData = users[email];
        if (userData && userData.password === password) {
          const userInfo = {
            email,
            role: userData.role,
            name: userData.name,
            nursingStation: userData.nursingStation,
          };
          setUser(userInfo);
          localStorage.setItem("hospitalUser", JSON.stringify(userInfo));
          resolve(userInfo);
        } else {
          reject(new Error("Invalid email or password"));
        }
      }, 1000);
    });
  };

  const logout = () => {
    setUser(null);
    // FIXED: Only remove user info, keep hospitalCallData intact
    localStorage.removeItem("hospitalUser");
    // DO NOT remove: localStorage.removeItem("hospitalCallData");
  };

  const value = {
    user,
    login,
    logout,
    loading,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
