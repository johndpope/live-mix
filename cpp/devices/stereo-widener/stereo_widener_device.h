#pragma once

#include "StereoWidener.h"

namespace livemix {

// Parameter ids shared with src/dsp/devices/stereo-widener.ts. Keep in sync.
enum class StereoWidenerParam : int {
  kWidth = 0,  // 0..1  0 = mono, 0.5 = normal stereo, 1 = super wide; default 0.5
};

// kkfonie's StereoWidener (Felt/Bloom/Sympathetic/Thesis, copied as
// StereoWidener.h/.cpp; device.json has what was changed) behind the device
// ABI. Width arrives unsmoothed and is ramped here over 5 ms per sample, the
// way Bloom drives it with juce::SmoothedValue, so knob moves stay
// click-free. Statically allocated; process() is allocation-free.
class StereoWidenerDevice {
 public:
  static constexpr int kMaxBlockFrames = 2048;
  static constexpr float kDefaultWidth = 0.5f;
  static constexpr float kWidthRampSeconds = 0.005f;
  // After this much exact digital silence the widener's own reset() is called
  // once. By 100 ms the bass low-pass has let its two states go (nothing under
  // 1e-30 is kept: settle_to_zero in StereoWidener.cpp) and every FIR buffer
  // (512 samples) holds only zeros, so the reset changes nothing that could be
  // heard.
  //
  // From that reset until the next sound, and once a width ramp has landed,
  // a block changes nothing and comes out as zeros: process() writes them
  // and leaves the widener alone.
  static constexpr float kSilenceResetSeconds = 0.1f;
  static constexpr int kMinSilenceResetFrames = 1024;

  void init(float sample_rate);
  void set_param(StereoWidenerParam param, float value);
  float width() const { return target_width_; }

  // Write up to kMaxBlockFrames of input here before each process() call;
  // process() consumes and clears it.
  float* in_left() { return in_left_; }
  float* in_right() { return in_right_; }

  void process(int frames);

  const float* out_left() const { return out_left_; }
  const float* out_right() const { return out_right_; }

  StereoWidener& widener() { return widener_; }
  // Reset and not ramping: a silent block is only cleared. Also a test hook.
  bool asleep() const { return silent_frames_ == silence_reset_frames_ && ramp_remaining_ == 0; }

 private:
  float target_width_ = kDefaultWidth;
  float current_width_ = kDefaultWidth;
  float width_step_ = 0.0f;
  int ramp_frames_ = 1;
  int ramp_remaining_ = 0;

  int silence_reset_frames_ = kMinSilenceResetFrames;
  int silent_frames_ = 0;

  StereoWidener widener_;

  float in_left_[kMaxBlockFrames] = {};
  float in_right_[kMaxBlockFrames] = {};
  float out_left_[kMaxBlockFrames] = {};
  float out_right_[kMaxBlockFrames] = {};
};

}  // namespace livemix
