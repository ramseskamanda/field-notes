// Written by parts/06-memory-outside-the-model/flat_map.py; don't edit by hand. 48 words from potion-base-8M (Minish Lab, MIT):
// x and y on a 640 x 600 page, n: the five true nearest words (index, similarity), near: which of them are also among the
// five nearest on the page.
export interface Word {
	w: string;
	x: number;
	y: number;
	n: [number, number][];
	near: boolean[];
}
export const KEPT = 152;
export const WORDS: Word[] = [
	{ w: 'memory', x: 263, y: 59, n: [[1, 0.55], [3, 0.34], [2, 0.28], [4, 0.28], [37, 0.16]], near: [true, true, true, true, false] },
	{ w: 'remember', x: 271, y: 84, n: [[2, 0.58], [0, 0.55], [4, 0.27], [20, 0.23], [3, 0.21]], near: [true, true, true, false, true] },
	{ w: 'forget', x: 269, y: 109, n: [[1, 0.58], [0, 0.28], [4, 0.23], [3, 0.16], [40, 0.08]], near: [true, true, true, true, true] },
	{ w: 'brain', x: 195, y: 32, n: [[4, 0.6], [0, 0.34], [1, 0.21], [2, 0.16], [23, 0.09]], near: [true, true, true, true, false] },
	{ w: 'mind', x: 189, y: 57, n: [[3, 0.6], [0, 0.28], [1, 0.27], [2, 0.23], [30, 0.1]], near: [true, true, true, true, false] },
	{ w: 'debt', x: 27, y: 154, n: [[7, 0.48], [6, 0.41], [9, 0.3], [8, 0.19], [33, 0.13]], near: [true, true, true, true, false] },
	{ w: 'loan', x: 34, y: 204, n: [[8, 0.45], [7, 0.43], [5, 0.41], [9, 0.3], [11, 0.13]], near: [true, true, true, true, false] },
	{ w: 'credit', x: 14, y: 179, n: [[5, 0.48], [6, 0.43], [8, 0.25], [9, 0.2], [11, 0.13]], near: [true, true, true, true, false] },
	{ w: 'bank', x: 52, y: 229, n: [[9, 0.48], [6, 0.45], [7, 0.25], [10, 0.22], [13, 0.21]], near: [true, true, true, true, false] },
	{ w: 'money', x: 66, y: 254, n: [[8, 0.48], [6, 0.3], [5, 0.3], [7, 0.2], [18, 0.09]], near: [true, true, true, true, false] },
	{ w: 'river', x: 60, y: 362, n: [[14, 0.3], [8, 0.22], [11, 0.21], [15, 0.19], [12, 0.18]], near: [true, false, true, true, false] },
	{ w: 'lake', x: 87, y: 462, n: [[16, 0.29], [10, 0.21], [13, 0.18], [46, 0.14], [14, 0.14]], near: [true, true, true, false, true] },
	{ w: 'sea', x: 165, y: 364, n: [[13, 0.49], [10, 0.18], [32, 0.17], [15, 0.17], [25, 0.15]], near: [true, true, false, false, false] },
	{ w: 'beach', x: 161, y: 389, n: [[12, 0.49], [15, 0.22], [47, 0.22], [8, 0.21], [32, 0.19]], near: [true, false, true, false, false] },
	{ w: 'rain', x: 50, y: 387, n: [[15, 0.47], [10, 0.3], [16, 0.26], [13, 0.18], [8, 0.17]], near: [true, true, true, true, false] },
	{ w: 'storm', x: 48, y: 412, n: [[14, 0.47], [16, 0.3], [13, 0.22], [10, 0.19], [12, 0.17]], near: [true, true, true, true, false] },
	{ w: 'snow', x: 70, y: 437, n: [[15, 0.3], [11, 0.29], [14, 0.26], [23, 0.18], [25, 0.13]], near: [true, true, true, false, false] },
	{ w: 'violin', x: 487, y: 481, n: [[19, 0.35], [18, 0.22], [20, 0.2], [25, 0.18], [27, 0.15]], near: [true, true, true, false, false] },
	{ w: 'guitar', x: 516, y: 401, n: [[20, 0.42], [17, 0.22], [28, 0.19], [25, 0.15], [26, 0.15]], near: [true, true, false, false, true] },
	{ w: 'orchestra', x: 482, y: 506, n: [[17, 0.35], [20, 0.16], [31, 0.13], [16, 0.13], [45, 0.11]], near: [true, true, false, false, false] },
	{ w: 'song', x: 524, y: 426, n: [[18, 0.42], [1, 0.23], [17, 0.2], [14, 0.17], [19, 0.16]], near: [true, false, true, false, true] },
	{ w: 'cat', x: 409, y: 159, n: [[22, 0.69], [27, 0.19], [24, 0.14], [30, 0.13], [37, 0.13]], near: [true, false, true, false, true] },
	{ w: 'kitten', x: 420, y: 184, n: [[21, 0.69], [24, 0.38], [25, 0.16], [30, 0.14], [23, 0.14]], near: [true, true, false, false, true] },
	{ w: 'dog', x: 508, y: 234, n: [[24, 0.7], [25, 0.36], [16, 0.18], [27, 0.14], [22, 0.14]], near: [true, true, false, true, true] },
	{ w: 'puppy', x: 501, y: 209, n: [[23, 0.7], [22, 0.38], [25, 0.32], [27, 0.14], [21, 0.14]], near: [true, true, true, true, true] },
	{ w: 'horse', x: 520, y: 259, n: [[23, 0.36], [24, 0.32], [44, 0.22], [17, 0.18], [22, 0.16]], near: [true, true, false, false, true] },
	{ w: 'coffee', x: 399, y: 346, n: [[28, 0.71], [45, 0.28], [27, 0.24], [29, 0.17], [18, 0.15]], near: [true, true, true, false, false] },
	{ w: 'tea', x: 433, y: 296, n: [[26, 0.24], [28, 0.24], [21, 0.19], [44, 0.17], [25, 0.15]], near: [true, true, false, false, true] },
	{ w: 'cafe', x: 393, y: 321, n: [[26, 0.71], [45, 0.38], [27, 0.24], [29, 0.22], [31, 0.19]], near: [true, true, true, false, false] },
	{ w: 'bread', x: 341, y: 233, n: [[30, 0.31], [28, 0.22], [34, 0.19], [33, 0.19], [26, 0.17]], near: [true, true, false, false, false] },
	{ w: 'cheese', x: 330, y: 258, n: [[29, 0.31], [32, 0.23], [22, 0.14], [21, 0.13], [18, 0.12]], near: [true, false, false, false, false] },
	{ w: 'lisbon', x: 320, y: 586, n: [[32, 0.66], [33, 0.32], [35, 0.28], [34, 0.25], [28, 0.19]], near: [true, true, true, true, false] },
	{ w: 'portugal', x: 324, y: 561, n: [[31, 0.66], [34, 0.34], [33, 0.32], [30, 0.23], [36, 0.22]], near: [true, true, true, false, true] },
	{ w: 'madrid', x: 318, y: 520, n: [[34, 0.56], [32, 0.32], [31, 0.32], [35, 0.2], [29, 0.19]], near: [true, true, true, false, false] },
	{ w: 'spain', x: 329, y: 495, n: [[33, 0.56], [32, 0.34], [31, 0.25], [36, 0.2], [29, 0.19]], near: [true, true, true, false, false] },
	{ w: 'paris', x: 208, y: 564, n: [[36, 0.62], [31, 0.28], [33, 0.2], [10, 0.16], [45, 0.13]], near: [true, true, true, false, false] },
	{ w: 'france', x: 204, y: 539, n: [[35, 0.62], [32, 0.22], [34, 0.2], [33, 0.16], [46, 0.15]], near: [true, true, false, true, true] },
	{ w: 'mother', x: 387, y: 64, n: [[39, 0.32], [38, 0.23], [42, 0.18], [0, 0.16], [21, 0.13]], near: [true, true, false, false, true] },
	{ w: 'father', x: 418, y: 14, n: [[39, 0.4], [37, 0.23], [41, 0.13], [47, 0.09], [46, 0.08]], near: [true, true, false, false, false] },
	{ w: 'daughter', x: 406, y: 39, n: [[38, 0.4], [37, 0.32], [42, 0.21], [46, 0.09], [13, 0.09]], near: [true, true, false, false, false] },
	{ w: 'brother', x: 342, y: 134, n: [[1, 0.12], [21, 0.11], [29, 0.11], [37, 0.1], [24, 0.09]], near: [true, true, false, true, false] },
	{ w: 'doctor', x: 193, y: 269, n: [[43, 0.42], [42, 0.19], [18, 0.13], [38, 0.13], [5, 0.12]], near: [true, true, false, false, false] },
	{ w: 'nurse', x: 231, y: 219, n: [[43, 0.45], [39, 0.21], [41, 0.19], [37, 0.18], [27, 0.14]], near: [true, false, true, false, false] },
	{ w: 'hospital', x: 214, y: 244, n: [[42, 0.45], [41, 0.42], [45, 0.31], [8, 0.2], [47, 0.19]], near: [true, true, false, false, false] },
	{ w: 'train', x: 359, y: 397, n: [[45, 0.4], [25, 0.22], [27, 0.17], [10, 0.17], [46, 0.16]], near: [true, false, false, false, true] },
	{ w: 'station', x: 343, y: 371, n: [[44, 0.4], [28, 0.38], [47, 0.34], [43, 0.31], [26, 0.28]], near: [true, true, true, false, true] },
	{ w: 'plane', x: 258, y: 421, n: [[47, 0.58], [44, 0.16], [36, 0.15], [11, 0.14], [12, 0.12]], near: [true, true, false, false, false] },
	{ w: 'airport', x: 254, y: 396, n: [[46, 0.58], [45, 0.34], [13, 0.22], [43, 0.19], [28, 0.15]], near: [true, true, true, false, false] },
];
