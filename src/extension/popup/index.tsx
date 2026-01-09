/// <reference types="chrome" />
import { ConfigProvider, theme } from 'antd';
import { MainTabs } from '../../components/MainTabs';
import './index.less';

// Simple theme config
const getThemeConfig = () => ({
  algorithm: theme.defaultAlgorithm,
  token: {
    colorPrimary: '#667eea',
    borderRadius: 8,
  },
});

export function PlaygroundPopup() {
  return (
    <ConfigProvider theme={getThemeConfig()}>
      <div className="popup-wrapper">
        <MainTabs />
      </div>
    </ConfigProvider>
  );
}
