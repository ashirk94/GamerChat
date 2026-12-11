import type { ComponentType, ReactElement, ReactNode } from 'react';
import { render, type RenderOptions } from '@testing-library/react';
import { Provider } from 'react-redux';
import { BrowserRouter as Router } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import { setupStore, type AppStore, type RootState } from './reduxStore';
import type { UserInfo } from './types';

type PreloadedState = Partial<RootState>;

interface ExtendedRenderOptions extends Omit<RenderOptions, 'queries'> {
  preloadedState?: PreloadedState;
  store?: AppStore;
}

// Create a test store with optional preloaded state
export const createTestStore = (preloadedState: PreloadedState = {}) =>
  setupStore(preloadedState);

// Custom render function that includes providers
export const renderWithProviders = (
  ui: ReactElement,
  {
    preloadedState = {},
    store = createTestStore(preloadedState),
    ...renderOptions
  }: ExtendedRenderOptions = {}
) => {
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <Provider store={store}>
        <Router>
          <ToastContainer />
          {children}
        </Router>
      </Provider>
    );
  }

  return { store, ...render(ui, { wrapper: Wrapper, ...renderOptions }) };
};

// Mock user data for testing
export const mockUser: UserInfo = {
  _id: 'test-user-id',
  email: 'testuser@example.com',
  displayName: 'testuser',
  fullName: 'Test User',
  bio: 'This is a test user',
  location: 'Test City',
  phone: '1234567890',
  visibility: 'public',
  profilePicture: null
};

// Mock authenticated state
export const mockAuthenticatedState = {
  auth: {
    userInfo: mockUser,
    token: null,
    profile: null
  }
} satisfies PreloadedState;

// Mock message data
export const mockMessages = [
  {
    _id: 'msg1',
    sender: 'testuser',
    recipient: 'otheruser',
    text: 'Hello there!',
    timestamp: new Date().toISOString()
  },
  {
    _id: 'msg2',
    sender: 'otheruser',
    recipient: 'testuser',
    text: 'Hi back!',
    timestamp: new Date().toISOString()
  }
];

// Mock group data
export const mockGroups = [
  {
    _id: 'group1',
    name: 'Test Group',
    members: ['testuser', 'otheruser'],
    admin: 'testuser'
  }
];

// Common test setup function
export const setupTest = async <P extends object>(
  Component: ComponentType<P>,
  props: P = {} as P,
  options: ExtendedRenderOptions = {}
) => {
  const utils = renderWithProviders(<Component {...props} />, options);
  return utils;
};

// Wait for async operations in tests
export const waitForAsync = () => new Promise(resolve => setTimeout(resolve, 0));

export * from '@testing-library/react';
export { default as userEvent } from '@testing-library/user-event';
