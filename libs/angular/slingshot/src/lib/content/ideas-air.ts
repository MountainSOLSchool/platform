import { Idea } from '../model';

export const AIR_IDEAS: Idea[] = [
    {
        id: 'car',
        topic: 'air',
        name: 'Cars idling at school',
        fact: 'Letting a car idle for more than 10 seconds burns more fuel, and makes more pollution, than turning it off and starting it again.',
        source: {
            name: 'US Department of Energy',
            url: 'https://afdc.energy.gov/conserve/idle-reduction-research',
        },
        look: [
            'How many cars idle at pickup, and for how long?',
            'Can you smell exhaust from the school door?',
            'Where do little kids stand while they wait?',
        ],
        fixes: [
            'Start a no-idle zone run by students',
            'Make signs that thank drivers for turning the key',
            'Plan a walk or bike day each month',
        ],
        videos: [
            {
                youtubeId: 'IFtnj-vzng4',
                title: 'How much do you know about idling?',
                by: 'Kentucky Energy and Environment Cabinet',
                seconds: 119,
            },
            {
                youtubeId: 'gHRwwsdalqA',
                title: 'Busting the idling myth',
                by: 'Massachusetts Energy and Environmental Affairs',
                seconds: 103,
            },
            {
                youtubeId: 'D9Uyum1TbPc',
                title: 'What is idling?',
                by: 'Grades of Green',
                seconds: 87,
            },
            {
                youtubeId: 'gjxhy3VhA4k',
                title: 'Childhood asthma and traffic pollution',
                by: 'Environmental Defense Fund',
                seconds: 75,
            },
            {
                youtubeId: 'mvO95kQOb0c',
                title: 'Study links asthma and traffic pollution',
                by: 'Scripps News',
                seconds: 155,
            },
        ],
    },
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
            'Does your county have any electric buses yet?',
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
        fact: 'In June 2023, smoke from fires in Canada put all of West Virginia under an air quality advisory. Smoke can travel a very long way.',
        source: {
            name: 'West Virginia Public Broadcasting',
            url: 'https://wvpublic.org/story/energy-environment/air-quality-alerts-issued-for-w-va/',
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
        id: 'blower',
        topic: 'air',
        name: 'Leaf blowers',
        fact: 'One hour with a commercial gas leaf blower makes as much smog-forming pollution as driving a new car about 1,100 miles.',
        source: {
            name: 'California Air Resources Board',
            url: 'https://ww2.arb.ca.gov/resources/fact-sheets/sore-small-engine-fact-sheet',
        },
        look: [
            'How many gas engines do you hear on a fall Saturday?',
            'Where do the leaves at your school go?',
            'What is living under a pile of leaves?',
        ],
        fixes: [
            'Run a rake day with friends and race the blower',
            'Ask your school to leave the leaves under its trees',
            'Compare a gas and an electric blower on sound and smell',
        ],
        videos: [
            {
                youtubeId: '6JiSB-uuYd4',
                title: 'Why some towns are banning leaf blowers',
                by: 'GBH News',
                seconds: 288,
            },
            {
                youtubeId: 'ISgHpUDeLBw',
                title: 'Students invent a quieter leaf blower',
                by: 'Johns Hopkins University',
                seconds: 118,
            },
            {
                youtubeId: 'vCjzcN_7JAU',
                title: 'Leave the leaves for wildlife',
                by: 'joegardener',
                seconds: 225,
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
            'Are the air vents blocked by books or furniture?',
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
