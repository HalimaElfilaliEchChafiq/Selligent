'use client';

import { Badge } from '@/components/ui/badge';
import {
  Globe,
  Mail,
  Phone,
  Smartphone,
  UserPlus,
  Zap,
  ThumbsUp,
  Camera,
  Send,
} from 'lucide-react';
import { ProspectSource } from '../types';
import type { ReactNode } from 'react';

const SOURCE_CONFIG: Record<ProspectSource, { label: string; icon: ReactNode }> = {
  [ProspectSource.WIDGET]: { label: 'Widget', icon: <Globe className="w-3 h-3" /> },
  [ProspectSource.WHATSAPP]: { label: 'WhatsApp', icon: <Smartphone className="w-3 h-3" /> },
  [ProspectSource.EMAIL]: { label: 'Email', icon: <Mail className="w-3 h-3" /> },
  [ProspectSource.PHONE]: { label: 'Phone', icon: <Phone className="w-3 h-3" /> },
  [ProspectSource.MANUAL]: { label: 'Manual', icon: <UserPlus className="w-3 h-3" /> },
  [ProspectSource.API]: { label: 'API', icon: <Zap className="w-3 h-3" /> },
  [ProspectSource.FACEBOOK]: { label: 'Facebook', icon: <ThumbsUp className="w-3 h-3" /> },
  [ProspectSource.INSTAGRAM]: { label: 'Instagram', icon: <Camera className="w-3 h-3" /> },
  [ProspectSource.TELEGRAM]: { label: 'Telegram', icon: <Send className="w-3 h-3" /> },
};

interface SourceBadgeProps {
  source: ProspectSource;
  className?: string;
}

export function SourceBadge({ source, className }: SourceBadgeProps) {
  const config = SOURCE_CONFIG[source] ?? SOURCE_CONFIG[ProspectSource.MANUAL];
  return (
    <Badge variant="outline" className={className}>
      {config.icon}
      {config.label}
    </Badge>
  );
}
