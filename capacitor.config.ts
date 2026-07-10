import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.focusflow.pomodoro',
  appName: 'FocusFlow',
  webDir: 'dist',
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_focus_flow',
      iconColor: '#2563EB',
    },
  },
}

export default config
