// Works out what to buy next, off the main thread: it tries every likely purchase,
// which takes a second or two when pound and kilogram plates mix.
import { suggestions } from './weights.js';

onmessage = ({ data }) => postMessage(suggestions(data));
