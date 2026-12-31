import type { Idea } from '../model';

export const OCEAN_IDEAS: Idea[] = [
    {
        id: 'bottle',
        topic: 'ocean',
        name: 'Trash in creeks and rivers',
        fact: 'The Monongahela runs to the Ohio, then the Mississippi, then the Gulf. Trash dropped anywhere in that huge river system can end up in the sea.',
        source: {
            name: 'U.S. Environmental Protection Agency',
            url: 'https://www.epa.gov/sites/default/files/2021-05/documents/trash_free_waters_mississippi_river_plastics_article.pdf',
        },
        look: [
            'Where does trash pile up after rain?',
            'What do you find most of?',
            'Which bigger river does your creek run into?',
        ],
        fixes: [
            'Ask your town about a trash trap on one storm drain',
            'Set up refill stations at ball games',
            'Clean one stretch of creek and count what you find',
        ],
        videos: [
            {
                youtubeId: '_GgSBEoQjY8',
                title: 'They tracked plastic trash. Here’s where it went.',
                by: 'Sci NC',
                seconds: 358,
            },
            {
                youtubeId: 'A1oSfubRwJw',
                title: 'Cleaning up America’s biggest river basin',
                by: 'NEWS CENTER Maine',
                seconds: 134,
            },
            {
                youtubeId: 'aZk2gm63vos',
                title: 'Mr. Trash Wheel eats river trash',
                by: 'CBS Texas',
                seconds: 199,
            },
            {
                youtubeId: '8zWbhvro3DA',
                title: 'Microplastics in rivers',
                by: 'Technology Networks',
                seconds: 674,
            },
        ],
    },
    {
        id: 'salt',
        topic: 'ocean',
        name: 'Road salt in streams',
        fact: 'In a federal study of 19 streams near cities, winter salt levels went up in 16. Some salt soaks into the ground and leaks into streams all summer.',
        source: {
            name: 'U.S. Geological Survey',
            url: 'https://www.usgs.gov/news/national-news-release/urban-stream-contamination-increasing-rapidly-due-road-salt',
        },
        look: [
            'Where are the piles of extra salt?',
            'Which creek does your parking lot drain to?',
            'Is there still salt on the ground after the ice is gone?',
        ],
        fixes: [
            'Sweep up and reuse extra salt',
            'Show your school how little salt it takes',
            'Shovel early so the sidewalk needs less salt',
        ],
        videos: [
            {
                youtubeId: 'PBTbRK6Z1ME',
                title: 'Winter salt use threatens local waterways',
                by: '12 On Your Side',
                seconds: 201,
            },
            {
                youtubeId: 'OTpQXJUuGYc',
                title: 'Is road salt making the Great Lakes saltier?',
                by: 'Michigan State University',
                seconds: 73,
            },
            {
                youtubeId: 'ZRSO3VLDkgM',
                title: 'Chloride and our water',
                by: 'Minnesota Pollution Control Agency',
                seconds: 200,
            },
            {
                youtubeId: 'ruPjdKfIYqg',
                title: 'Our fresh water is getting saltier: how you can help',
                by: 'Toronto and Region Conservation Authority',
                seconds: 86,
            },
        ],
    },
    {
        id: 'drain',
        topic: 'ocean',
        name: 'Storm drains',
        fact: 'Rain picks up oil, fertilizer and dirt from streets. Storm drains carry it to streams and rivers without cleaning it.',
        source: {
            name: 'U.S. Environmental Protection Agency',
            url: 'https://www.epa.gov/soakuptherain/soak-rain-whats-problem',
        },
        look: [
            'Where does the drain by your school come out?',
            'What is sitting around it right now?',
            'Where does rain run fast, and where does it soak in?',
        ],
        fixes: [
            'Get permission to mark drains with “drains to creek”',
            'Plant a rain garden where water runs off the roof',
            'Adopt one drain and keep it clear of trash and leaves',
        ],
        videos: [
            {
                youtubeId: '6WEg292OuiQ',
                title: 'What’s allowed to go in a storm drain?',
                by: 'Penn State Extension',
                seconds: 296,
            },
            {
                youtubeId: 'GrBEEjijxaY',
                title: 'Fifteen to the river: stormwater runoff explained',
                by: 'West Michigan Environmental Action Council',
                seconds: 110,
            },
            {
                youtubeId: 'AIzjjBRRilM',
                title: 'Green streets, rain gardens and roofs',
                by: 'Chesapeake Bay Program',
                seconds: 445,
            },
            {
                youtubeId: 'AwrPNh8PyfI',
                title: 'Slowing down stormwater',
                by: 'WUSA9',
                seconds: 206,
            },
        ],
    },
    {
        id: 'meds',
        topic: 'ocean',
        name: 'Medicine in the water',
        fact: 'Scientists tested 444 small streams across the US and often found traces of medicine. Some of those streams had no sewage plant on them.',
        source: {
            name: 'U.S. Geological Survey',
            url: 'https://www.usgs.gov/news/pharmaceuticals-common-small-streams-us',
        },
        look: [
            'Where can people near you drop off old medicine?',
            'Do people you know flush it, trash it or keep it?',
            'Where does the water go after your town’s sewage plant?',
        ],
        fixes: [
            'Make a map of drop boxes in your county',
            'Put up posters before the next Take Back Day',
            'Find out what your town’s sewage plant can and cannot take out of the water',
        ],
        videos: [
            {
                youtubeId: 'ozwNEsuG0TM',
                title: 'Bad medicine? Drugs in the water',
                by: 'Michigan Engineering',
                seconds: 223,
            },
            {
                youtubeId: '56W3_p4eSoU',
                title: 'Medicine found in South Florida fish',
                by: 'WKMG News 6 Orlando',
                seconds: 80,
            },
            {
                youtubeId: 'D1WFfTVmmOM',
                title: 'Antidepressants in the water make shrimp too calm',
                by: 'Associated Press',
                seconds: 92,
            },
            {
                youtubeId: 'fivtpezray8',
                title: 'West Virginia’s Drug Take Back Day',
                by: 'WBOY 12 News',
                seconds: 43,
            },
        ],
    },
    {
        id: 'microfiber',
        topic: 'ocean',
        name: 'Plastic fibers from laundry',
        fact: 'Polyester and nylon clothes shed tiny plastic fibers in the wash. Water treatment catches most of them, but some still reach rivers and the ocean.',
        source: {
            name: 'U.S. Environmental Protection Agency',
            url: 'https://www.epa.gov/sites/default/files/2020-08/documents/article_2_microfibers_formatted.pdf',
        },
        look: [
            'What are your favorite clothes made of? Check the tags.',
            'How many loads does your house wash in a week?',
            'What does dryer lint look like up close?',
        ],
        fixes: [
            'Wash full loads in cold water on a short cycle',
            'Ask your team to try a fiber-catching wash bag',
            'Start a “wear it twice” week for hoodies and jeans',
        ],
        videos: [
            {
                youtubeId: 'ItAcf22FcTg',
                title: 'Keeping laundry microplastics out of the water',
                by: 'NBC News',
                seconds: 192,
            },
            {
                youtubeId: 'BqkekY5t7KY',
                title: 'The Story of Microfibers',
                by: 'The Story of Stuff Project',
                seconds: 167,
            },
            {
                youtubeId: 'pC3GplKBudY',
                title: 'The dirty little secret in your laundry',
                by: 'ABC 7 Chicago',
                seconds: 214,
            },
        ],
    },
    {
        id: 'crayfish',
        topic: 'ocean',
        name: 'Crayfish in trouble',
        fact: 'Rusty crayfish spread when people empty their bait buckets, and they push out native crayfish. In West Virginia, crayfish can only go back where they were caught.',
        source: {
            name: 'West Virginia Fishing Regulations 2026',
            url: 'https://wvdnr.gov/wp-content/uploads/2026/02/Pub_Regs_Fishing_2026_DNR_WILD_pp.pdf',
        },
        look: [
            'What bait do people use at your fishing spot?',
            'What happens to the bait that is left over?',
            'Can you find crayfish holes along the bank?',
        ],
        fixes: [
            'Put a “don’t dump your bait” sign and a trash can at a fishing spot',
            'Ask a bait shop to hand out a card with the rule',
            'Teach new anglers how to get rid of bait',
        ],
        videos: [
            {
                youtubeId: 'IK2viBlBC_k',
                title: 'Saving at-risk stream animals at West Liberty University',
                by: 'WCHS-TV, Charleston',
                seconds: 155,
            },
            {
                youtubeId: 'FdMXy_Q-yXU',
                title: 'The Big Sandy crayfish',
                by: 'WCHS-TV, Charleston',
                seconds: 180,
            },
            {
                youtubeId: 'vS1ecrIsjDg',
                title: 'This guy loves crawdads, snakes and teaching',
                by: 'West Virginia Public Broadcasting',
                seconds: 347,
            },
            {
                youtubeId: 'k_Y-tSAPbXw',
                title: 'Rusty crayfish in Pennsylvania',
                by: 'Pennsylvania Fish and Boat Commission',
                seconds: 92,
            },
            {
                youtubeId: 'RGcjYFd5HJk',
                title: 'Bait and invasive species: a surprising connection',
                by: 'Prairie Sportsman, Pioneer PBS',
                seconds: 536,
            },
        ],
    },
    {
        id: 'dogs',
        topic: 'ocean',
        name: 'Dog poop and creeks',
        fact: 'One study found 23 million bacteria in a single gram of dog poop. When it is left on the ground, rain can wash it into the creek.',
        source: {
            name: 'U.S. Environmental Protection Agency',
            url: 'https://www.epa.gov/sites/default/files/2016-01/documents/stoppointless_article.pdf',
        },
        look: [
            'How many piles can you count on one trail?',
            'How far is the nearest trash can?',
            'Which way does the rain run from there?',
        ],
        fixes: [
            'Ask your town for a bag station on one trail',
            'Flag every pile for a day so people see how many there are',
            'Keep a bag holder filled at your local park',
        ],
        videos: [
            {
                youtubeId: '6WEg292OuiQ',
                title: 'What’s allowed to go in a storm drain?',
                by: 'Penn State Extension',
                seconds: 296,
            },
            {
                youtubeId: 'sFEZ6YoeyMI',
                title: 'How the EPA traces poop in water back to the animal',
                by: 'Federal Laboratory Consortium',
                seconds: 159,
            },
            {
                youtubeId: 'qg1Qkmq1DfU',
                title: 'Stormwater pollution: pet waste',
                by: 'City of Port St. Lucie',
                seconds: 64,
            },
        ],
    },
    {
        id: 'trout',
        topic: 'ocean',
        name: 'Brook trout',
        fact: 'The brook trout is West Virginia’s state fish. It now lives in less than three quarters of the places it used to.',
        source: { name: 'Trout Unlimited', url: 'https://www.tu.org/?p=27998' },
        look: [
            'Which creeks near you stay cold all summer?',
            'Is there shade over the water, or is it out in the sun?',
            'Is there a pipe or a dam that a fish could not get past?',
        ],
        fixes: [
            'Plant trees that will shade one stretch of creek',
            'Take the creek’s temperature every week and make a chart',
            'Ask your teacher about raising trout in class',
        ],
        videos: [
            {
                youtubeId: 'q6gGSeCeBZ4',
                title: 'Students let their trout go',
                by: 'Saucy Studios',
                seconds: 239,
            },
            {
                youtubeId: 'do89pLvwLqI',
                title: 'A trout release day',
                by: 'Reading Eagle',
                seconds: 86,
            },
            {
                youtubeId: 'Qnx54oOthCE',
                title: 'Little Stream, Big Magic',
                by: 'Trout Unlimited',
                seconds: 393,
            },
            {
                youtubeId: '__TJa_lKJRg',
                title: 'A beautiful mess: improving brook trout habitat',
                by: 'Trout Unlimited',
                seconds: 328,
            },
        ],
    },
];
