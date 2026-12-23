import { expect, it } from 'vitest';
import { rawTwins } from './cameraFiles';

it('finds the RAW half of the photos a camera saved twice', () => {
  const day = ['DCIM/IMG_1.CR3', 'DCIM/IMG_1.JPG', 'DCIM/IMG_2.CR3', 'Other/IMG_2.JPG', 'DCIM/dsc_3.nef', 'DCIM/DSC_3.jpeg', 'DCIM/IMG_1.MOV'];
  expect([...rawTwins(day)]).toEqual(['DCIM/IMG_1.CR3', 'DCIM/dsc_3.nef']);
  expect(rawTwins(['a.dng', 'b.jpg']).size).toBe(0);
});
