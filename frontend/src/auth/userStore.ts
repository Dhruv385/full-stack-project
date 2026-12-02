import { create } from 'zustand';
import * as authApi from '../api/auth';
import type { User } from '../api/auth';

type UserStore = {
  user: User | null;
  setUser: (user: User | null) => void;
  login: (email: string, password: string) => Promise<void>;
  signup: (name: string, email: string, password: string) => Promise<void>;
  refreshUser: () => Promise<void>;
  updateProfile: (data: Partial<Pick<User, 'name' | 'email'>>) => Promise<void>;
  updateProfileImage: (file: File) => Promise<void>;
  deleteProfileImage: () => Promise<void>;
};

export const useUserStore = create<UserStore>((set, get) => ({
  user: null,

  setUser: (user) => set({ user }),

  login: async (email, password) => {
    set({ user: await authApi.login(email, password) });
  },

  signup: async (name, email, password) => {
    set({ user: await authApi.signup(name, email, password) });
  },

  refreshUser: async () => {
    const user = await authApi.fetchMe();
    set({ user });
  },

  updateProfile: async (data) => {
    const currentUser = get().user;
    if (!currentUser) throw new Error('You must be signed in to update your profile.');

    const updatedUser = await authApi.updateProfile(data);

    set({ user: { ...currentUser, ...updatedUser } });
  },

  updateProfileImage: async (file) => {
    const currentUser = get().user;
    if (!currentUser) throw new Error('You must be signed in to update your profile image.');

    const updatedUser = await authApi.uploadProfileImage(file);
    set({ user: { ...currentUser, ...updatedUser } });
  },

  deleteProfileImage: async () => {
    const currentUser = get().user;
    if (!currentUser) throw new Error('You must be signed in to delete your profile image.');

    const updatedUser = await authApi.deleteProfileImage();
    set({ user: { ...currentUser, ...updatedUser } });
  },
}));