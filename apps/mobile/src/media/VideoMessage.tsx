import { StyleSheet } from 'react-native';
import { useVideoPlayer, VideoView, type VideoSource } from 'expo-video';

/** Vídeo da conversa: toca com controles nativos e com streaming (suporte a Range no servidor). */
export function VideoMessage({ source }: { source: VideoSource }) {
  const player = useVideoPlayer(source, (instance) => {
    instance.loop = false;
  });
  return <VideoView player={player} nativeControls contentFit="contain" style={styles.video} />;
}

const styles = StyleSheet.create({
  video: { width: 240, height: 180, borderRadius: 8, backgroundColor: '#000000' },
});
