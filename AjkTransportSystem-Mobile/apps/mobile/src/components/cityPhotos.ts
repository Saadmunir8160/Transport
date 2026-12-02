import type { ImageSourcePropType } from 'react-native';

/**
 * Real photographs of the cities, all CC BY 2.0 from Flickr. Each needs its
 * credit shown in the app (Help > Photo credits). A city with no licensed
 * photograph keeps its drawn tile until the operator supplies one.
 */
export interface CityPhoto {
  source: ImageSourcePropType;
  title: string;
  author: string;
  license: string;
  url: string;
}

/* eslint-disable @typescript-eslint/no-require-imports */
export const cityPhotos: Record<string, CityPhoto> = {
  muzaffarabad: {
    source: require('../../assets/cities/muzaffarabad.jpg'),
    title: 'Muzaffarabad city from the hills',
    author: 'haroonmughal',
    license: 'CC BY 2.0',
    url: 'https://www.flickr.com/photos/37373811@N05/34105145190',
  },
  mirpur: {
    source: require('../../assets/cities/mirpur.jpg'),
    title: 'Shrine of Mian Muhammad Bakhsh, Khari Sharif, Mirpur',
    author: 'meemainseen',
    license: 'CC BY 2.0',
    url: 'https://www.flickr.com/photos/32072133@N06/5991107387',
  },
  kotli: {
    // Supplied by the project team; source and licence still to be recorded.
    source: require('../../assets/cities/kotli.webp'),
    title: 'Kotli and the Poonch river',
    author: 'supplied by the AJK Transport team',
    license: 'used with permission',
    url: '',
  },
  bhimber: {
    // Supplied by the project team; source and licence still to be recorded.
    source: require('../../assets/cities/bhimber.webp'),
    title: 'A waterfall in the hills of Bhimber',
    author: 'supplied by the AJK Transport team',
    license: 'used with permission',
    url: '',
  },
  bagh: {
    // Supplied by the project team; source and licence still to be recorded.
    source: require('../../assets/cities/bagh.jpg'),
    title: 'Hill meadows above Bagh',
    author: 'supplied by the AJK Transport team',
    license: 'used with permission',
    url: '',
  },
  sudhanoti: {
    // Supplied by the project team; source and licence still to be recorded.
    source: require('../../assets/cities/sudhanoti.webp'),
    title: 'A hill road through the pines of Sudhanoti',
    author: 'supplied by the AJK Transport team',
    license: 'used with permission',
    url: '',
  },
  rawalakot: {
    source: require('../../assets/cities/rawalakot.jpg'),
    title: 'Banjosa lake, Rawalakot',
    author: 'J.zaib',
    license: 'CC BY 2.0',
    url: 'https://www.flickr.com/photos/59963914@N04/7668358252',
  },
  neelum: {
    source: require('../../assets/cities/neelum.jpg'),
    title: 'Neelum Valley',
    author: 'haroonmughal',
    license: 'CC BY 2.0',
    url: 'https://www.flickr.com/photos/37373811@N05/24265027988',
  },
};
/* eslint-enable @typescript-eslint/no-require-imports */
