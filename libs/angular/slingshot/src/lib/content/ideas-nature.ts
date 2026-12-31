import type { Idea } from '../model';

export const NATURE_IDEAS: Idea[] = [
    {
        id: 'bank',
        topic: 'nature',
        name: 'Muddy creeks',
        fact: 'Tree roots hold a creek bank together. Take the trees away and the bank can cave in and wash downstream.',
        source: {
            name: 'Penn State Extension',
            url: 'https://extension.psu.edu/roadside-guide-to-clean-water-riparian-buffers',
        },
        look: [
            'Is the water brown after it rains?',
            'Where is the bank bare or falling in?',
            'How close to the water does anyone mow?',
        ],
        fixes: [
            'Plant native trees along one stretch of bank',
            'Ask a landowner to stop mowing to the edge',
            'Take the same photo after every big rain and show what changes',
        ],
        videos: [
            {
                youtubeId: 'Qe4EOBQPEII',
                title: 'Habitat and stream restoration in Monongahela Forest',
                by: 'West Virginia Department of Commerce',
                seconds: 121,
            },
            {
                youtubeId: '__TJa_lKJRg',
                title: 'A beautiful mess: improving brook trout habitat',
                by: 'Trout Unlimited',
                seconds: 328,
            },
            {
                youtubeId: 'opfyJMEG9xs',
                title: 'Planting trees along a stream',
                by: 'ForestryTV',
                seconds: 124,
            },
            {
                youtubeId: 'QI41Fe09pSc',
                title: 'Hellbender habitat: why streamside trees matter',
                by: 'Virginia Forest Landowner Education Program',
                seconds: 899,
            },
        ],
    },
    {
        id: 'hellbender',
        topic: 'nature',
        name: 'Hellbenders',
        fact: 'North America’s biggest salamander can grow about two feet long and breathes through its skin. It needs cool, clean, moving water.',
        source: {
            name: 'U.S. Fish & Wildlife Service',
            url: 'https://www.fws.gov/species/eastern-hellbender-cryptobranchus-alleganiensis-alleganiensis',
        },
        look: [
            'Which creeks near you are cold and rocky?',
            'Are people stacking or moving the big rocks?',
            'Is the creek bottom clean gravel or covered in mud?',
        ],
        fixes: [
            'Put up “leave the rocks” signs where people swim',
            'Protect the trees along one creek',
            'Teach people who fish what to do if they catch one',
        ],
        videos: [
            {
                youtubeId: 'GK-Iwlkq2bY',
                title: 'The Last Dragons',
                by: 'Freshwaters Illustrated',
                seconds: 588,
            },
            {
                youtubeId: 'wq71MaVvMos',
                title: 'In Search of the Eastern Hellbender',
                by: 'U.S. Fish & Wildlife Service',
                seconds: 211,
            },
            {
                youtubeId: 'nQ8eLKGUX0k',
                title: 'Untamed Science: Hellbender',
                by: 'North Carolina Zoo',
                seconds: 415,
            },
        ],
    },
    {
        id: 'orange',
        topic: 'nature',
        name: 'Orange creeks from old mines',
        fact: 'Water draining from old coal mines pollutes nearly 2,500 miles of West Virginia streams. The iron in it can turn a creek orange.',
        source: {
            name: 'U.S. Environmental Protection Agency',
            url: 'https://www.epa.gov/system/files/documents/2023-03/muddy-creek-watershed.pdf',
        },
        look: [
            'Have you seen orange rocks in a creek?',
            'Does anything live under them?',
            'Who is already cleaning it up?',
        ],
        fixes: [
            'Join a creek test day with a local watershed group',
            'Map the orange spots you can see from roads and trails',
            'Interview someone who remembers the creek before it was cleaned up',
        ],
        videos: [
            {
                youtubeId: 'Ej4sUXR4nfU',
                title: 'Cleaning up Deckers Creek near Morgantown',
                by: 'Environment Matters',
                seconds: 242,
            },
            {
                youtubeId: 'hYFtx69zXAU',
                title: 'Morgantown plant treats acid mine drainage',
                by: 'WBOY 12 News',
                seconds: 132,
            },
            {
                youtubeId: 'WD3fUaBbOxU',
                title: 'Treating mine drainage in the Cheat River watershed',
                by: 'Environment Matters',
                seconds: 461,
            },
            {
                youtubeId: '75ksHfLsmso',
                title: 'Restoring Deckers Creek: legacy of the Richard Mine',
                by: 'Friends of Deckers Creek',
                seconds: 993,
            },
        ],
    },
    {
        id: 'firefly',
        topic: 'nature',
        name: 'Fireflies and light pollution',
        fact: 'West Virginia has 40 kinds of fireflies, and their numbers have dropped. Bright lights at night make it hard for them to see each other flash.',
        source: {
            name: 'West Virginia Division of Natural Resources',
            url: 'https://wvdnr.gov/wvdnr-launches-citizen-science-project-to-track-firefly-sightings-2/',
        },
        look: [
            'Which lights near you stay on all night?',
            'Where do you still see fireflies?',
            'Do you count more flashes away from the porch light?',
        ],
        fixes: [
            'Try a lights-out week on your street in June',
            'Ask your school to put one outdoor light on a motion sensor',
            'Count fireflies in the same spot each week and make a chart',
        ],
        videos: [
            {
                youtubeId: 'QT918diEKdc',
                title: 'Lights out? Fireflies face extinction threats',
                by: 'Tufts University',
                seconds: 83,
            },
            {
                youtubeId: 'PeA8TBg2px0',
                title: 'How fireflies communicate',
                by: 'TEDx Talks, Orit Peleg',
                seconds: 813,
            },
            {
                youtubeId: 'UspYvt9A8V0',
                title: 'What light pollution does, and how to cut it',
                by: 'WNDU 16 News Now',
                seconds: 311,
            },
            {
                youtubeId: 'z7hvjGC8BcQ',
                title: 'Fireflies light up summer but are still in decline',
                by: 'Associated Press',
                seconds: 78,
            },
        ],
    },
    {
        id: 'lawn',
        topic: 'nature',
        name: 'Native plants instead of lawn',
        fact: 'Oaks feed more than 1,000 kinds of caterpillars, and songbirds feed those caterpillars to their chicks. Mowed grass offers them much less.',
        source: {
            name: 'National Wildlife Federation',
            url: 'https://www.nwf.org/Magazines/National-Wildlife/2024/Fall/Gardening/Planting-Oak-Trees',
        },
        look: [
            'How much of your school is just grass?',
            'What grows where nobody mows?',
            'How many insects can you count in one minute on grass, then on wildflowers?',
        ],
        fixes: [
            'Turn one strip of lawn into native plants',
            'Give away native seeds',
            'Ask the school to leave one corner unmowed until fall',
        ],
        videos: [
            {
                youtubeId: 'Tt8qspvW4FY',
                title: 'Turn your yard into a homegrown national park',
                by: 'Pattrn',
                seconds: 196,
            },
            {
                youtubeId: '-LeISpJsUXY',
                title: 'How to turn a lawn into native plants',
                by: 'VPM, Virginia public media',
                seconds: 546,
            },
            {
                youtubeId: 'cnfd21yIBjk',
                title: 'How native plants bring wildlife home',
                by: 'Wild Ones St. Louis',
                seconds: 621,
            },
        ],
    },
    {
        id: 'hemlock',
        topic: 'nature',
        name: 'Saving hemlock trees',
        fact: 'A tiny insect is killing the hemlocks that shade our creeks. In West Virginia, trees usually die 4 to 10 years after it arrives.',
        source: {
            name: 'National Park Service, Bluestone River',
            url: 'https://www.nps.gov/blue/learn/nature/hemlock-woolly-adelgid.htm',
        },
        look: [
            'Can you find white fuzz under the hemlock needles?',
            'Is the creek cooler under these trees?',
            'Which hemlocks near you already look gray or thin?',
        ],
        fixes: [
            'Survey the hemlocks in one park and tell the people who run it',
            'Raise money to have an expert treat one big tree',
            'Make a guide that shows people what to look for',
        ],
        videos: [
            {
                youtubeId: 'oz7gf54QjaY',
                title: 'Protecting hemlocks in the New River Gorge',
                by: 'New River Gorge National Park and Preserve',
                seconds: 110,
            },
            {
                youtubeId: 'Zu1-iTvbzvY',
                title: 'Save the Hemlocks',
                by: 'Blue Ridge Parkway Foundation',
                seconds: 219,
            },
            {
                youtubeId: 'CRFwKed-RXk',
                title: 'How can you control hemlock woolly adelgids?',
                by: 'University of Georgia Extension',
                seconds: 268,
            },
            {
                youtubeId: 'AdrpdjozP6M',
                title: 'Tiny beetles that fight back',
                by: 'Adirondack Explorer',
                seconds: 150,
            },
        ],
    },
    {
        id: 'mayfly',
        topic: 'nature',
        name: 'Creek bugs and clean water',
        fact: 'Young mayflies need cool, clean water with plenty of oxygen. Finding them under a rock is a good sign for the creek.',
        source: {
            name: 'National Park Service, New River Gorge',
            url: 'https://home.nps.gov/neri/learn/nature/benthic-macroinvertebrates.htm',
        },
        look: [
            'What lives under the rocks in your creek?',
            'Is it different above and below the road?',
            'Which bugs do you find most of?',
        ],
        fixes: [
            'Test one creek every season',
            'Teach younger kids to do a bug count',
            'Post your results where your town can see them',
        ],
        videos: [
            {
                youtubeId: 'vHyorstx85w',
                title: 'Collecting macroinvertebrates in streams',
                by: 'Ohio University’s Voinovich School',
                seconds: 369,
            },
            {
                youtubeId: 'e8IISFGtN5o',
                title: 'Studying macroinvertebrates for stream and pond health',
                by: 'South Carolina ETV',
                seconds: 366,
            },
            {
                youtubeId: 'pd2U-QfdgmM',
                title: 'Monitoring the health of Ohio’s streams',
                by: 'Ohio Department of Natural Resources',
                seconds: 189,
            },
        ],
    },
    {
        id: 'bats',
        topic: 'nature',
        name: 'Bats and white-nose syndrome',
        fact: 'A fungus that attacks bats in winter has caused a dramatic drop in some species at New River Gorge. Little brown bats are one of them.',
        source: {
            name: 'National Park Service, New River Gorge',
            url: 'https://www.nps.gov/articles/neri-bat-monitoring.htm',
        },
        look: [
            'How many bats can you count at sunset, from the ground?',
            'Which caves near you are closed, and why?',
            'Where could a bat rest near your school?',
        ],
        fixes: [
            'Put up a bat house with an adult’s help',
            'Make a sign about cleaning your boots and gear between caves',
            'Run a bat count night where everyone watches and nobody touches',
        ],
        videos: [
            {
                youtubeId: 'KAIfoVoD8kg',
                title: 'Counting bats at Grandview',
                by: 'WCHS-TV, Charleston',
                seconds: 140,
            },
            {
                youtubeId: 'sJun3sBPZ-Q',
                title: 'White-nose syndrome is killing millions of bats',
                by: 'CBS Evening News',
                seconds: 135,
            },
            {
                youtubeId: 'BzA2b92cWg4',
                title: 'Bats in crisis',
                by: 'National Park Service',
                seconds: 264,
            },
            {
                youtubeId: 'rlqx9S3-Pbs',
                title: 'Listening for bats in the New River Gorge',
                by: 'New River Gorge National Park and Preserve',
                seconds: 102,
            },
        ],
    },
    {
        id: 'ramps',
        topic: 'nature',
        name: 'Overharvested ramps',
        fact: 'A ramp grown from seed takes 5 to 7 years before the bulb is ready to dig. A patch can be gone much faster than it grows back.',
        source: {
            name: 'NC State Extension',
            url: 'https://content.ces.ncsu.edu/cultivation-of-ramps-allium-tricoccum-and-a-burdickii',
        },
        look: [
            'Who in your family digs ramps, and where did they learn?',
            'Is the patch bigger or smaller than it used to be?',
            'Do people take the whole plant or just a leaf?',
        ],
        fixes: [
            'With someone who knows ramps well, show how to take one leaf and leave the bulb',
            'Plant young ramps in a shady spot, with permission',
            'Ask a ramp dinner to share where its ramps come from',
        ],
        videos: [
            {
                youtubeId: 'bu8CpDQvJXE',
                title: 'Edible Mountain: how to sustainably harvest ramps',
                by: 'West Virginia Public Broadcasting',
                seconds: 229,
            },
            {
                youtubeId: 'NM9VObkf7m4',
                title: 'Green gold: foraging for wild ramps',
                by: 'WHYY, Philadelphia public media',
                seconds: 358,
            },
            {
                youtubeId: 'XPYsvQAQ2Ss',
                title: 'Planting ramps in forests',
                by: 'Forest Farming',
                seconds: 369,
            },
            {
                youtubeId: 'LwbBHhqUcbk',
                title: 'Growing wild herbs like ginseng and ramps',
                by: 'West Virginia Public Broadcasting',
                seconds: 86,
            },
        ],
    },
    {
        id: 'crossing',
        topic: 'nature',
        name: 'Salamanders and spring pools',
        fact: 'On rainy nights in late February and March, spotted salamanders walk to small pools to lay eggs. Some have to cross roads to get there.',
        source: {
            name: 'West Virginia Division of Natural Resources',
            url: 'https://wvdnr.gov/salamander-saturday-learn-more-about-these-gems-of-west-virginia/',
        },
        look: [
            'Which roads near you run between woods and a pond?',
            'Where do you hear frogs on the first warm, rainy nights?',
            'Which pools dry up by summer?',
        ],
        fixes: [
            'Ask your town for a “slow down” sign on rainy spring nights',
            'Plan a crossing night with adults, bright vests and flashlights',
            'Map the small pools near your school so people know to protect them',
        ],
        videos: [
            {
                youtubeId: 'CY0koKon99s',
                title: 'A road tunnel made for salamanders in Bristol, Tennessee',
                by: 'Tennessee Valley Uncharted',
                seconds: 269,
            },
            {
                youtubeId: 'y1__ryJ2bw8',
                title: 'Helping salamanders cross the road at Oak Ridge',
                by: 'WBIR Channel 10',
                seconds: 137,
            },
            {
                youtubeId: 'JliuiOAjS70',
                title: 'Big Night Maine: helping amphibians and collecting data',
                by: 'NEWS CENTER Maine',
                seconds: 301,
            },
            {
                youtubeId: 'qYk3VFIPvPo',
                title: 'Volunteers help thousands of amphibians migrate',
                by: 'NJ.com',
                seconds: 201,
            },
        ],
    },
    {
        id: 'monarch',
        topic: 'nature',
        name: 'Monarch butterflies',
        fact: 'In the fall, monarchs may fly more than 2,000 miles to Mexico. Their caterpillars eat milkweed, so they need it growing all along the way.',
        source: {
            name: 'U.S. Fish & Wildlife Service',
            url: 'https://www.fws.gov/species/monarch-danaus-plexippus',
        },
        look: [
            'Can you find milkweed near your home or school?',
            'Which flowers near you are still open in September?',
            'Who mows the places where milkweed could grow?',
        ],
        fixes: [
            'Plant native milkweed and fall flowers in one sunny spot',
            'Ask your school to mow after the monarchs leave',
            'Count the monarchs you see and report them to a science project',
        ],
        videos: [
            {
                youtubeId: 'ShoIPhQRyw8',
                title: 'A West Virginia warning about monarchs',
                by: 'WTRF',
                seconds: 147,
            },
            {
                youtubeId: 'yhBqBw3S8O0',
                title: 'Students plant gardens to help monarchs',
                by: 'CBS Evening News',
                seconds: 147,
            },
            {
                youtubeId: 'lWOySU_hAz0',
                title: 'A monarch butterfly swarm',
                by: 'Nature on PBS',
                seconds: 188,
            },
            {
                youtubeId: 'Q4_90JhhfhM',
                title: 'All about monarch butterflies',
                by: 'WWF Wild Classroom',
                seconds: 286,
            },
        ],
    },
    {
        id: 'bare',
        topic: 'nature',
        name: 'Bare ground growing back',
        fact: 'Soil can grow a living skin that holds it in place. One footprint can kill it, and it may take decades to come back.',
        source: {
            name: 'National Park Service',
            url: 'https://www.nps.gov/articles/000/idkt_biosoils.htm',
        },
        look: [
            'Where near you is the ground bare, and why?',
            'Is anything small starting to grow there, like moss?',
            'Where do people cut across instead of staying on the path?',
        ],
        fixes: [
            'Rope off one worn spot and take a photo of it every week',
            'Make a sign that tells people what is growing back',
            'Mark one clear path so the rest of the ground can rest',
        ],
        videos: [
            {
                youtubeId: 'hDvMkhLhjrI',
                title: 'Biological soil crust',
                by: 'Canyonlands National Park',
                seconds: 190,
            },
            {
                youtubeId: 'klqXsDIb18Y',
                title: 'Moab’s living soil',
                by: 'Discover Moab',
                seconds: 176,
            },
            {
                youtubeId: 'cqaR8xkJ8es',
                title: 'It’s alive! Soil crusts in the desert',
                by: 'Sonoran Desert Network',
                seconds: 249,
            },
        ],
    },
];
