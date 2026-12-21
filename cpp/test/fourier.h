#pragma once

// The Fourier transform the native harnesses take their spectra with.

#include <complex>
#include <vector>

#include "support/test_kit.h"

namespace testkit {

// Turns `x` into its spectrum, in the same vector: bin k becomes the sum over j
// of x[j] e^(-2 pi i jk / n), with no window and no scaling. The length n has
// to be a power of two.
//
// A row is every `apart`-th sample, and bin k of row r is kept at
// k * apart + r. At first each sample is a row, and its own spectrum. Every
// pass joins the rows in pairs. The second of a pair starts `apart` samples
// after the first, so its bins are turned by that delay: added to the first's
// they are the lower half of the joined bins, taken from them the upper half.
// The last pass leaves one row, in order, so nothing is ever sorted (Stockham's
// way). Each turn comes from its own angle, so that no rounding is carried from
// one to the next.
inline void fourier_transform(std::vector<std::complex<double>>& x) {
  const size_t n = x.size();
  std::vector<std::complex<double>> joined(n);
  for (size_t apart = n / 2; apart > 0; apart /= 2) {
    for (size_t k = 0; k * apart < n / 2; ++k) {
      const double angle = -2.0 * kPi * static_cast<double>(k * apart) / static_cast<double>(n);
      const std::complex<double> turn = std::polar(1.0, angle);
      for (size_t row = 0; row < apart; ++row) {
        const std::complex<double> first = x[2 * k * apart + row];
        const std::complex<double> second = x[(2 * k + 1) * apart + row] * turn;
        joined[k * apart + row] = first + second;
        joined[k * apart + row + n / 2] = first - second;
      }
    }
    x.swap(joined);
  }
}

}  // namespace testkit
