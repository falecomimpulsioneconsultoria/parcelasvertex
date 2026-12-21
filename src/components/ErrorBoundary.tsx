import { Component, type ReactNode, type ErrorInfo } from 'react';
import { Box, Typography, Button, Paper } from '@mui/material';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary capturou um erro:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <Paper
          variant="outlined"
          sx={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: 300,
            gap: 2,
            p: 4,
            borderRadius: 3,
            borderColor: 'error.main',
            bgcolor: 'background.paper'
          }}
        >
          <WarningAmberIcon sx={{ fontSize: 48, color: 'error.main' }} />
          <Typography variant="h6" sx={{ fontWeight: 700, color: 'error.main', fontFamily: 'Outfit, sans-serif' }}>
            Erro ao carregar esta seção
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', textAlign: 'center', maxWidth: 420 }}>
            {this.state.errorMessage || 'Ocorreu um erro inesperado. Tente recarregar a página.'}
          </Typography>
          <Box sx={{ mt: 1 }}>
            <Button
              variant="outlined"
              color="error"
              onClick={() => this.setState({ hasError: false, errorMessage: '' })}
              sx={{ borderRadius: 2, textTransform: 'none', fontWeight: 600 }}
            >
              Tentar novamente
            </Button>
          </Box>
        </Paper>
      );
    }

    return this.props.children;
  }
}
