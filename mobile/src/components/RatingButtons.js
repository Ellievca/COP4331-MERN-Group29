import { Pressable, Text, View } from 'react-native';
import { reviewStyles as styles } from '../styles/components';
import { RATINGS } from '../utils/format';

const LOOKS = {
  1: [styles.again, styles.againText],
  2: [styles.hard, styles.hardText],
  3: [styles.good, styles.goodText],
  4: [styles.easy, styles.easyText],
};

// Again / Hard / Good / Easy in a 2×2 grid. onRate(value) gets 1–4.
export default function RatingButtons({ onRate, disabled = false }) {
  return (
    <View style={styles.grid}>
      {RATINGS.map(({ value, label, hint }) => {
        const [look, textLook] = LOOKS[value];
        return (
          <Pressable
            key={value}
            style={({ pressed }) => [
              styles.rating,
              look,
              pressed && styles.pressed,
              disabled && styles.disabled,
            ]}
            onPress={() => onRate(value)}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={`${label}: ${hint}`}
          >
            <Text style={[styles.label, textLook]}>{label}</Text>
            <Text style={[styles.hint, textLook]}>{hint}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
