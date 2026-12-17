import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { BRAND_ASSETS } from '../types';
import {
  createEpisode,
  createMovie,
  createNewsArticle,
  createNotification,
  createSeason,
  createSeries,
  createVideo,
  saveCategory,
  saveGenre,
  saveHeroBanner,
  saveSystemConfig,
  saveVipPlan,
} from './firestoreService';

/**
 * Explicit, admin-triggered, sentinel-guarded starter catalog initializer.
 * Never called automatically on mount or empty snapshots.
 * Uses deterministic IDs and never overwrites already existing records.
 */
export async function seedStarterCatalog(): Promise<{ created: number; skipped: boolean }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Administrator sign-in required.');

  try {
    const sentinel = await getDoc(doc(db, 'systemMeta', 'config'));
    if (sentinel.exists() && sentinel.data()?.catalogInitialized === true) {
      return { created: 0, skipped: true };
    }

    let created = 0;

    // Helper: create only if document does not exist (strict non-destructive rule)
    const missing = async (path: string) => !(await getDoc(doc(db, path))).exists();

    // 1. Starter Movies (open-source Google sample streams so playback works immediately)
    if (await missing('movies/mov_savanna_horizon')) {
      await createMovie(
        {
          title: 'Savanna Horizon',
          description:
            'In 2042, an energy architect traverses a vast equatorial valley of solar monoliths to uncover why the regional grid is pulsing with encrypted frequencies from a forgotten orbital relay.',
          posterUrl: BRAND_ASSETS.heroSavanna,
          backdropUrl: BRAND_ASSETS.heroSavanna,
          releaseYear: 2026,
          genre: 'Sci-Fi',
          category: 'Originals',
          duration: '10m',
          durationSeconds: 596,
          contentRating: 'PG-13',
          cast: ['Amara Okafor', 'David Mensah', 'Lina Haddad', 'Kenji Sato'],
          director: 'Chidi Eze',
          language: 'English',
          subtitleTracks: ['en::English::', 'fr::Français::', 'ar::العربية::', 'sw::Kiswahili::'],
          trailerUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
          videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
          isTrending: true,
          isPopular: true,
          isVip: false,
          status: 'published',
        },
        'mov_savanna_horizon'
      );
      created++;
    }

    if (await missing('movies/mov_obsidian_echo')) {
      await createMovie(
        {
          title: 'Obsidian Echo',
          description:
            'When an encrypted diplomatic courier vanishes on a rain-drenched autumn night, a retired intelligence analyst retraces twenty-four hours of shadowed alliances across three coastal capitals.',
          posterUrl: BRAND_ASSETS.posterObsidian,
          backdropUrl: BRAND_ASSETS.backdropCoastal,
          releaseYear: 2026,
          genre: 'Thriller',
          category: 'Featured Cinema',
          duration: '12m',
          durationSeconds: 734,
          contentRating: '16+',
          cast: ['Idris Bello', 'Sofia Conti', 'Marcus Weber', 'Nadia Al-Mansoor'],
          director: 'Tunde Balogun',
          language: 'English',
          subtitleTracks: ['en::English::', 'es::Español::', 'de::Deutsch::'],
          trailerUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
          videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
          isTrending: true,
          isPopular: true,
          isVip: true,
          status: 'published',
        },
        'mov_obsidian_echo'
      );
      created++;
    }

    // 2. Starter Series with Independent Seasons & Episodes
    if (await missing('series/ser_emerald_crown')) {
      await createSeries(
        {
          title: 'The Emerald Crown',
          description:
            'Across misty highland citadels and shifting trade alliances, a newly crowned sovereign must unify rival houses while guarding an ancient archive that could rewrite the continent’s history.',
          posterUrl: BRAND_ASSETS.posterEmerald,
          backdropUrl: BRAND_ASSETS.posterEmerald,
          releaseYear: 2026,
          genre: 'Drama',
          category: 'Originals',
          contentRating: 'TV-14',
          cast: ['Zainab Lawal', 'Kofi Boateng', 'Elena Rossi', 'Tariq Nassar'],
          creator: 'Amina Yusuf',
          language: 'English',
          trailerUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4',
          isFeatured: true,
          isPopular: true,
          isTrending: true,
          isVip: false,
          status: 'published',
        },
        'ser_emerald_crown'
      );
      created++;

      const s1Id = await createSeason(
        'ser_emerald_crown',
        {
          seasonNumber: 1,
          title: 'Season 1: The Highland Oath',
          description: 'The succession begins as the northern banners gather above the mist.',
          posterUrl: BRAND_ASSETS.posterEmerald,
          releaseYear: 2026,
          status: 'published',
        },
        'season_1'
      );
      await createEpisode(
        'ser_emerald_crown',
        s1Id,
        {
          seasonNumber: 1,
          episodeNumber: 1,
          sortOrder: 1,
          title: 'Ash and Torchlight',
          description: 'On the eve of the winter council, a sealed treaty resurfaces inside the royal vault.',
          thumbnailUrl: BRAND_ASSETS.posterEmerald,
          duration: '14m',
          durationSeconds: 888,
          releaseDate: '2026-10-12',
          videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4',
          subtitleTracks: ['en::English::', 'fr::Français::', 'ha::Hausa::'],
          status: 'published',
        },
        'ep_1'
      );
      await createEpisode(
        'ser_emerald_crown',
        s1Id,
        {
          seasonNumber: 1,
          episodeNumber: 2,
          sortOrder: 2,
          title: 'Harbor of Salt',
          description: 'Envoys sail south to negotiate timber and grain before the monsoon closes the straits.',
          thumbnailUrl: BRAND_ASSETS.backdropCoastal,
          duration: '11m',
          durationSeconds: 653,
          releaseDate: '2026-10-19',
          videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
          subtitleTracks: ['en::English::', 'yo::Yorùbá::'],
          status: 'published',
        },
        'ep_2'
      );
    }

    // 3. Starter Standalone Videos
    if (await missing('videos/vid_coastal_pulse')) {
      await createVideo(
        {
          title: 'Coastal Pulse: Atlantic Harbors at Dawn',
          description:
            'An intimate documentary portrait following shipwrights, marine navigators, and coastal communities shaping modern maritime trade along the golden hour shoreline.',
          thumbnailUrl: BRAND_ASSETS.backdropCoastal,
          category: 'Documentaries',
          genre: 'Documentary',
          duration: '10m',
          durationSeconds: 596,
          uploadDate: '2026-11-18',
          videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
          subtitleTracks: ['en::English::', 'pt::Português::'],
          creatorName: 'dFlix+ Docs',
          contentRating: 'G',
          isTrending: true,
          isVip: false,
          status: 'published',
        },
        'vid_coastal_pulse'
      );
      created++;
    }

    if (await missing('videos/vid_soundstage_session')) {
      await createVideo(
        {
          title: 'Inside the Soundstage: Anamorphic Lighting',
          description:
            'Go behind the lens with cinematographers breaking down tungsten rim lighting, dolly choreography, and natural shadow sculpting on independent cinema sets.',
          thumbnailUrl: BRAND_ASSETS.thumbSoundstage,
          category: 'Interviews',
          genre: 'Educational',
          duration: '12m',
          durationSeconds: 734,
          uploadDate: '2026-11-29',
          videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
          subtitleTracks: ['en::English::'],
          creatorName: 'dFlix+ Studio Craft',
          contentRating: 'PG',
          isTrending: false,
          isVip: false,
          status: 'published',
        },
        'vid_soundstage_session'
      );
      created++;
    }

    // 4. Starter News Articles (Rich Editorial HTML)
    if (await missing('news/art_cinema_pavilion')) {
      await createNewsArticle(
        {
          headline: 'Independent Cinema Pavilion Opens Global 2026 Showcase',
          summary:
            'Filmmakers from twenty-four countries gather for premieres, technical lighting masterclasses, and independent streaming distribution panels.',
          coverImageUrl: BRAND_ASSETS.newsFestival,
          galleryImages: [
            `${BRAND_ASSETS.newsFestival}::Evening arrival at the main timber-and-glass cinema pavilion.`,
            `${BRAND_ASSETS.thumbSoundstage}::Directors workshop inside Stage B during opening week.`,
            `${BRAND_ASSETS.heroSavanna}::Opening night screening still from Savanna Horizon.`,
          ],
          author: 'Fola Adeyemi',
          category: 'Festivals',
          publishedDate: '2026-12-01',
          contentHtml: `
            <p>Directors, editors, composers, and independent studio founders gathered at dusk this week as the 2026 Global Showcase Pavilion opened its doors to audiences and press.</p>
            <h2>A New Chapter for Independent Streaming</h2>
            <p>Panelists highlighted how creator-friendly digital platforms like <strong>dFlix+</strong> are connecting regional storytelling directly to multilingual global audiences without losing editorial voice or visual craft.</p>
            <blockquote>"Great cinema travels effortlessly when audiences have crisp streaming, authentic subtitles, and thoughtful curation in their own language."</blockquote>
            <h3>Key Showcase Highlights</h3>
            <ul>
              <li>World premiere of <em>Savanna Horizon</em> in anamorphic widescreen.</li>
              <li>Two-day workshop covering natural tungsten cinematography and adaptive audio mixes.</li>
              <li>Co-production roundtables linking West African, European, Middle Eastern, and Asian studios.</li>
            </ul>
            <p>Full director interviews and behind-the-scenes reels are now streaming inside the dFlix+ Videos section.</p>
          `,
          readTimeMinutes: 3,
          tags: ['Cinema', 'Festival', 'Independent Film', 'Streaming'],
          isFeatured: true,
          isTrending: true,
          status: 'published',
        },
        'art_cinema_pavilion'
      );
      created++;
    }

    // 5. Hero Banners (linked to real catalog documents)
    if (await missing('heroBanners/hero_1')) {
      await saveHeroBanner(
        {
          title: 'Savanna Horizon',
          description:
            'An energy architect crosses a valley of solar monoliths to decode a signal hidden inside the continental grid.',
          backdropUrl: BRAND_ASSETS.heroSavanna,
          contentType: 'movie',
          contentId: 'mov_savanna_horizon',
          category: 'Originals',
          genre: 'Sci-Fi',
          releaseYear: 2026,
          contentRating: 'PG-13',
          ctaLabel: 'Watch Now',
          ctaUrl: '',
          displayOrder: 1,
          isActive: true,
        },
        'hero_1'
      );
      created++;
    }

    if (await missing('heroBanners/hero_2')) {
      await saveHeroBanner(
        {
          title: 'The Emerald Crown',
          description:
            'Rival highland houses converge as a newly crowned sovereign defends an archive that could reshape history.',
          backdropUrl: BRAND_ASSETS.posterEmerald,
          contentType: 'series',
          contentId: 'ser_emerald_crown',
          category: 'Originals',
          genre: 'Drama',
          releaseYear: 2026,
          contentRating: 'TV-14',
          ctaLabel: 'Watch Now',
          ctaUrl: '',
          displayOrder: 2,
          isActive: true,
        },
        'hero_2'
      );
      created++;
    }

    if (await missing('heroBanners/hero_3')) {
      await saveHeroBanner(
        {
          title: 'Coastal Pulse',
          description:
            'Dawn breaks over vibrant Atlantic harbors in this portrait of modern navigators and shipwrights.',
          backdropUrl: BRAND_ASSETS.backdropCoastal,
          contentType: 'video',
          contentId: 'vid_coastal_pulse',
          category: 'Documentaries',
          genre: 'Documentary',
          releaseYear: 2026,
          contentRating: 'G',
          ctaLabel: 'Watch Now',
          ctaUrl: '',
          displayOrder: 3,
          isActive: true,
        },
        'hero_3'
      );
      created++;
    }

    // 6. Core Categories, Genres, VIP Plans & Welcome Notification
    const starterGenres = ['Sci-Fi', 'Thriller', 'Drama', 'Documentary', 'Action', 'Comedy'];
    for (let i = 0; i < starterGenres.length; i++) {
      const gId = `gen_${starterGenres[i].toLowerCase().replace(/[^a-z0-9]/g, '')}`;
      if (await missing(`genres/${gId}`)) {
        await saveGenre({ name: starterGenres[i], description: '', sortOrder: i + 1, status: 'published' }, gId);
      }
    }

    const starterCats: { id: string; name: string; scope: 'movie' | 'series' | 'video' | 'news' | 'all' }[] = [
      { id: 'cat_originals', name: 'Originals', scope: 'all' },
      { id: 'cat_featured', name: 'Featured Cinema', scope: 'movie' },
      { id: 'cat_entertainment', name: 'Entertainment', scope: 'video' },
      { id: 'cat_documentaries', name: 'Documentaries', scope: 'video' },
      { id: 'cat_music_videos', name: 'Music Videos', scope: 'video' },
      { id: 'cat_educational', name: 'Educational Videos', scope: 'video' },
      { id: 'cat_interviews', name: 'Interviews', scope: 'video' },
      { id: 'cat_trailers', name: 'Trailers', scope: 'video' },
      { id: 'cat_short_films', name: 'Short Films', scope: 'video' },
      { id: 'cat_festivals', name: 'Festivals', scope: 'news' },
      { id: 'cat_industry', name: 'Industry News', scope: 'news' },
    ];
    for (let i = 0; i < starterCats.length; i++) {
      const c = starterCats[i];
      if (await missing(`categories/${c.id}`)) {
        await saveCategory({ name: c.name, scope: c.scope, description: '', sortOrder: i + 1, status: 'published' }, c.id);
      }
    }

    if (await missing('vipPlans/vip_weekly')) {
      await saveVipPlan(
        {
          name: 'dFlix+ VIP Weekly',
          billingCycle: 'weekly',
          priceLabel: 'TBD via DTC',
          currency: 'DTC',
          features: [
            'Early access to dFlix+ VIP original premieres',
            'Ad-free adaptive HD & 4K streaming where supported',
            'VIP member badge on profile and comments',
            'Synced watchlist & resume across all devices',
          ],
          isActive: true,
          sortOrder: 0,
        },
        'vip_weekly'
      );
    }

    if (await missing('vipPlans/vip_monthly')) {
      await saveVipPlan(
        {
          name: 'dFlix+ VIP Monthly',
          billingCycle: 'monthly',
          priceLabel: 'TBD via DTC',
          currency: 'DTC',
          features: [
            'Early access to dFlix+ VIP original premieres',
            'Ad-free adaptive HD & 4K streaming where supported',
            'VIP member badge on profile and comments',
            'Synced watchlist & resume across all devices',
          ],
          isActive: true,
          sortOrder: 1,
        },
        'vip_monthly'
      );
    }

    if (await missing('vipPlans/vip_annual')) {
      await saveVipPlan(
        {
          name: 'dFlix+ VIP Annual',
          billingCycle: 'annual',
          priceLabel: 'TBD via DTC',
          currency: 'DTC',
          features: [
            'All Monthly VIP benefits for 12 full months',
            'Priority access to festival showcases & exclusives',
            'Multi-device family streaming readiness',
            'Annual member savings via DTC Payments',
          ],
          isActive: true,
          sortOrder: 2,
        },
        'vip_annual'
      );
    }

    if (await missing('notifications/ntf_welcome')) {
      await setDoc(doc(db, 'notifications', 'ntf_welcome'), {
        title: 'Welcome to dFlix+',
        message: 'Savanna Horizon and Season 1 of The Emerald Crown are now streaming across all devices.',
        type: 'announcement',
        contentType: 'movie',
        contentId: 'mov_savanna_horizon',
        imageUrl: BRAND_ASSETS.heroSavanna,
        status: 'published',
        createdBy: uid,
        createdAt: serverTimestamp(),
      });
    } else {
      void createNotification;
    }

    // Mark sentinel doc so seeding never runs twice unintentionally
    await saveSystemConfig({
      catalogInitialized: true,
      siteName: 'dFlix+',
      supportEmail: 'support@dflixplus.com',
      dtcPaymentsStatus: 'awaiting_credentials',
      deltaAuthStatus: 'firebase_active_delta_ready',
      aiTranslationStatus: 'framework_ready',
    });

    return { created, skipped: false };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'systemMeta/config');
  }
}
