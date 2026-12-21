import { createTheme } from '@mui/material';

export interface GeminiSurfaceTokens {
  sidebarBg: string;
  pillBg: string;
  navActiveBg: string;
  navActiveColor: string;
  navHoverBg: string;
}

export const getGeminiSurfaceTokens = (darkMode: boolean): GeminiSurfaceTokens => ({
  sidebarBg: darkMode ? '#09090B' : '#F4F4F5',
  pillBg: darkMode ? '#18181B' : '#F4F4F5',
  navActiveBg: darkMode ? '#18181B' : '#E4E4E7',
  navActiveColor: darkMode ? '#FAFAFA' : '#09090B',
  navHoverBg: darkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgba(9, 9, 11, 0.04)',
});

export const GEMINI_ACCENT_GRADIENT = 'linear-gradient(135deg, #2563EB 0%, #7C3AED 100%)';

export const createGeminiTheme = (darkMode: boolean) =>
  createTheme({
    palette: {
      mode: darkMode ? 'dark' : 'light',
      primary: darkMode
        ? {
            main: '#3B82F6',
            light: '#60A5FA',
            dark: '#2563EB',
            contrastText: '#FFFFFF',
          }
        : {
            main: '#2563EB',
            light: '#3B82F6',
            dark: '#1D4ED8',
            contrastText: '#FFFFFF',
          },
      secondary: darkMode
        ? {
            main: '#A78BFA',
            contrastText: '#1E1B4B',
          }
        : {
            main: '#7C3AED',
            contrastText: '#FFFFFF',
          },
      success: darkMode
        ? {
            main: '#34D399',
            dark: '#10B981',
            contrastText: '#022C22',
          }
        : {
            main: '#059669',
            dark: '#047857',
            contrastText: '#FFFFFF',
          },
      warning: darkMode
        ? {
            main: '#FBBF24',
            contrastText: '#451A03',
          }
        : {
            main: '#D97706',
            contrastText: '#FFFFFF',
          },
      error: darkMode
        ? {
            main: '#FB7185',
            contrastText: '#4C0519',
          }
        : {
            main: '#E11D48',
            contrastText: '#FFFFFF',
          },
      info: darkMode
        ? {
            main: '#38BDF8',
            contrastText: '#082F49',
          }
        : {
            main: '#0284C7',
            contrastText: '#FFFFFF',
          },
      divider: darkMode ? '#27272A' : '#E4E4E7',
      background: {
        default: darkMode ? '#09090B' : '#FAFAFA',
        paper: darkMode ? '#111114' : '#FFFFFF',
      },
      text: {
        primary: darkMode ? '#FAFAFA' : '#09090B',
        secondary: darkMode ? '#A1A1AA' : '#52525B',
      },
    },
    shape: {
      borderRadius: 6,
    },
    typography: {
      fontFamily: 'Inter, sans-serif',
      h1: { fontFamily: 'Outfit, sans-serif', letterSpacing: '-0.02em' },
      h2: { fontFamily: 'Outfit, sans-serif', letterSpacing: '-0.02em' },
      h3: { fontFamily: 'Outfit, sans-serif', letterSpacing: '-0.02em' },
      h4: { fontFamily: 'Outfit, sans-serif', letterSpacing: '-0.015em' },
      h5: { fontFamily: 'Outfit, sans-serif', letterSpacing: '-0.015em' },
      h6: { fontFamily: 'Outfit, sans-serif', letterSpacing: '-0.015em' },
    },
    components: {
      MuiButton: {
        styleOverrides: {
          root: {
            textTransform: 'none',
            borderRadius: 6,
            fontWeight: 600,
            boxShadow: 'none',
            '&:hover': {
              boxShadow: 'none',
            },
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: 'none',
          },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: {
            borderRadius: 10,
            backgroundImage: 'none',
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            borderRadius: 12,
            backgroundImage: 'none',
          },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 6,
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: {
            borderRadius: 6,
            fontWeight: 600,
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: {
            borderColor: darkMode ? '#27272A' : '#E4E4E7',
            fontVariantNumeric: 'tabular-nums',
          },
        },
      },
      MuiTab: {
        styleOverrides: {
          root: {
            textTransform: 'none',
            fontWeight: 600,
          },
        },
      },
    },
  });
