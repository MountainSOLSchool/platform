import { Idea } from '../model';

export const AIR_IDEAS: Idea[] = [
    {
        id: 'bus',
        topic: 'air',
        name: 'Electric school buses',
        fact: 'More than 25 million American children ride a school bus. Diesel exhaust is harder on kids, because they breathe faster and their lungs are still growing.',
        source: {
            name: 'US Environmental Protection Agency',
            url: 'https://www.epa.gov/dera/reducing-diesel-emissions-school-buses',
        },
        look: [
            'What happened to your county’s electric buses?',
            'Do buses idle in a line outside your school?',
            'What do your bus drivers think about their buses?',
        ],
        fixes: [
            'Interview a bus driver about the ride and the fumes',
            'Ask your school board how old the buses are',
            'Ask for buses to shut off while they wait',
        ],
        videos: [
            {
                youtubeId: 'cI8dmpPEDAg',
                title: 'West Virginia schools welcome electric buses',
                by: 'WCHS-TV',
                seconds: 79,
            },
            {
                youtubeId: 'hJBdyOiPlLc',
                title: 'Oakland’s all-electric school buses',
                by: 'CBS Evening News',
                seconds: 171,
            },
            {
                youtubeId: 'V6y2ajPLyDA',
                title: 'School buses that power the grid',
                by: 'FOX 13 Seattle',
                seconds: 243,
            },
            {
                youtubeId: 'tjifPWd-oqA',
                title: 'The American school bus is going electric',
                by: 'Bloomberg News',
                seconds: 92,
            },
        ],
    },
    {
        id: 'smoke',
        topic: 'air',
        name: 'Wildfire smoke',
        fact: 'On July 17, 2026, smoke from fires in Canada pushed Morgantown’s air quality number to 244. That is very unhealthy for everyone.',
        source: {
            name: 'WAJR',
            url: 'https://wajr.com/2026/07/17/local-health-officials-issue-health-recommendations-due-to-wildfire-smoke/',
        },
        look: [
            'Do you remember a day when the sky looked wrong?',
            'What is the air quality number on AirNow today?',
            'Who near you has the hardest time on a smoky day?',
        ],
        fixes: [
            'Fly a colored flag at school that shows the day’s air quality',
            'Make a plan for sports and recess on smoky days',
            'Set up one clean air room with a good filter',
        ],
        videos: [
            {
                youtubeId: '1mCQQ1Q8EUY',
                title: 'Wildfire smoke hundreds of miles away',
                by: 'PBS NewsHour',
                seconds: 323,
            },
            {
                youtubeId: 'vqQwKe8rLOE',
                title: 'Protect yourself from fine particles',
                by: 'CBC News',
                seconds: 390,
            },
            {
                youtubeId: '69oDcZ_6PIU',
                title: 'Canada’s wildfire smoke seen from space',
                by: 'Guardian News',
                seconds: 111,
            },
            {
                youtubeId: 'FPmSkrxWXVs',
                title: 'Experts explain the risks of smoke',
                by: 'WTOL11',
                seconds: 132,
            },
        ],
    },
    {
        id: 'burn',
        topic: 'air',
        name: 'Burning trash',
        fact: 'Burning trash in a barrel makes much more dioxin than burning it in a city incinerator. Dioxins are highly toxic, and they settle on crops and in water.',
        source: {
            name: 'US Environmental Protection Agency',
            url: 'https://archive.epa.gov/epawaste/nonhaz/municipal/web/html/index-3.html',
        },
        look: [
            'Do you ever smell burning plastic near home?',
            'What does trash pickup or a trip to the dump cost where you live?',
            'What is in your trash that could be recycled or composted?',
        ],
        fixes: [
            'Make a map of free dump days and recycling spots in your county',
            'Start a compost pile for food scraps and leaves',
            'Explain what a burn barrel gives off, without blaming anyone',
        ],
        videos: [
            {
                youtubeId: '_DKjc8RS3hw',
                title: 'Why it’s illegal to burn trash in North Carolina',
                by: 'WNCT 9 On Your Side',
                seconds: 105,
            },
            {
                youtubeId: 'rh17hDY8EBM',
                title: 'Back yard burning',
                by: 'EPA Ireland',
                seconds: 120,
            },
            {
                youtubeId: 'wFk3XU5maBI',
                title: 'Learn before you burn',
                by: 'American Lung Association',
                seconds: 122,
            },
        ],
    },
    {
        id: 'monitor',
        topic: 'air',
        name: 'Air quality near you',
        fact: 'West Virginia has 55 counties, but the state runs air monitors in only about a dozen of them. In the rest, it is hard to know exactly what you are breathing.',
        source: {
            name: 'West Virginia Department of Environmental Protection',
            url: 'https://dep.wv.gov/daq/air-monitoring',
        },
        look: [
            'Where is the closest air monitor to your school?',
            'When does the air smell worst, and what is happening then?',
            'Is the air different by the road and in the woods?',
        ],
        fixes: [
            'Borrow or buy a small air sensor and test five spots',
            'Ask your school to host a sensor on its roof',
            'Make a simple chart of your air for one week',
        ],
        videos: [
            {
                youtubeId: 'rN_58obQP54',
                title: 'High schools help monitor Montana’s air',
                by: 'KPAX-TV',
                seconds: 145,
            },
            {
                youtubeId: 'gE84M6w1oyw',
                title: 'Chicago measures air block by block',
                by: 'FOX 32 Chicago',
                seconds: 464,
            },
            {
                youtubeId: 'AoW1I8Y9EKA',
                title: 'How a network of air sensors works',
                by: 'KPIX CBS News Bay Area',
                seconds: 164,
            },
            {
                youtubeId: 'I8_wGagyTWo',
                title: 'Students, air pollution and DIY sensing',
                by: 'NILU',
                seconds: 686,
            },
        ],
    },
    {
        id: 'classroom',
        topic: 'air',
        name: 'Classroom air quality',
        fact: 'Most people spend about 90 percent of their time indoors. Some kinds of pollution can be two to five times higher inside than outside.',
        source: {
            name: 'US Environmental Protection Agency',
            url: 'https://www.epa.gov/iaq-schools/why-indoor-air-quality-important-schools',
        },
        look: [
            'Does your classroom feel stuffy by the afternoon?',
            'Are there damp spots, or vents blocked by books?',
            'Which sprays and cleaners get used in the room?',
        ],
        fixes: [
            'Clear every blocked vent in one day',
            'Build a box fan filter with a teacher',
            'Borrow a carbon dioxide meter and chart one school day',
        ],
        videos: [
            {
                youtubeId: 'F9hB9BgonHs',
                title: 'Why ventilation matters in schools',
                by: 'UC Davis Energy',
                seconds: 391,
            },
            {
                youtubeId: 'ycgLBUfIM_c',
                title: 'Why filters matter in schools',
                by: 'UC Davis Energy',
                seconds: 492,
            },
            {
                youtubeId: 'hIuH-2naozI',
                title: 'How to build a Corsi-Rosenthal box',
                by: 'UC Davis College of Engineering',
                seconds: 513,
            },
            {
                youtubeId: 'c_9q1-hLcdg',
                title: 'Box fan filters for classrooms',
                by: 'CBS 58',
                seconds: 111,
            },
        ],
    },
];
